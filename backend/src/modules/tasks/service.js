import { prisma } from '../../common/prisma.js';
import { NotFoundError, ConflictError, ForbiddenError, ValidationError } from '../../common/errors.js';
import { evaluateTransition } from './stateMachine.js';
import { wouldCreateCycle } from './cycleDetection.js';
import { eventBus, DomainEvents } from '../../events/bus.js';
import { config } from '../../config/index.js';

const WORKFLOW_ORDER = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];

function isForwardWorkflowMove(fromStatus, toStatus) {
  return WORKFLOW_ORDER.indexOf(toStatus) > WORKFLOW_ORDER.indexOf(fromStatus);
}

export async function listForProject(projectId, filters = {}) {
  const page = filters.page || 1;
  const pageSize = filters.pageSize || 20;
  const where = {
    projectId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.assignee ? { assigneeId: filters.assignee } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.search
      ? { OR: [{ title: { contains: filters.search, mode: 'insensitive' } }, { description: { contains: filters.search, mode: 'insensitive' } }] }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.task.findMany({
      where,
      include: { assignee: true, blocksRelations: true, blockedByRelations: true },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.task.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

// Full dataset for CSV export (Product Spec §5.1) — no pagination, but same filter shape.
export async function* streamForExport(projectId, filters = {}) {
  const where = {
    projectId,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.assignee ? { assigneeId: filters.assignee } : {}),
    ...(filters.priority ? { priority: filters.priority } : {}),
    ...(filters.search
      ? { OR: [{ title: { contains: filters.search, mode: 'insensitive' } }, { description: { contains: filters.search, mode: 'insensitive' } }] }
      : {}),
  };
  const pageSize = 200;
  let page = 0;
  // Cursor-free keyset via skip/take is fine at this scale; documented as a known
  // limitation for very large projects (Product Spec §5.3.4).
  for (;;) {
    const rows = await prisma.task.findMany({
      where,
      include: { assignee: true },
      orderBy: { createdAt: 'asc' },
      skip: page * pageSize,
      take: pageSize,
    });
    if (rows.length === 0) return;
    for (const row of rows) yield row;
    page += 1;
  }
}

export async function getById(id) {
  const task = await prisma.task.findUnique({
    where: { id },
    include: {
      assignee: true,
      blocksRelations: { include: { relatedTask: { include: { project: true } } } },
      blockedByRelations: { include: { task: { include: { project: true } } } },
      subtasks: true,
      parentTask: true,
    },
  });
  if (!task) throw new NotFoundError('Task not found');
  return task;
}

export async function create(projectId, actor, input) {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { taskIdBase: true } });
  if (!project) throw new NotFoundError('Project not found');
  const lastTask = await prisma.task.findFirst({
    where: { projectId },
    orderBy: [{ taskNumber: 'desc' }, { createdAt: 'desc' }],
    select: { taskNumber: true },
  });
  const taskNumber = (lastTask?.taskNumber || 0) + 1;
  const task = await prisma.task.create({
    data: {
      projectId,
      title: input.title,
      description: input.description || '',
      status: input.status || 'TODO',
      priority: input.priority || 'MEDIUM',
      assigneeId: input.assigneeId || null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      parentTaskId: input.parentTaskId || null,
      position: taskNumber - 1,
      taskNumber,
      shortId: project.taskIdBase + taskNumber,
    },
  });
  await logActivity('TASK', task.id, actor.id, 'created', { title: task.title });
  if (task.assigneeId) {
    eventBus.emit(DomainEvents.TASK_ASSIGNED, { task, assigneeId: task.assigneeId, actorId: actor.id });
  }
  return task;
}

// Implements Product Spec §4.1 (state machine + admin override) and §4.2 (workflow-level
// warnings, never blocking). Also enforces optimistic locking (Engineering Spec §1).
export async function update(id, actor, input) {
  const existing = await prisma.task.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError('Task not found');

  if (existing.version !== input.version) {
    throw new ConflictError('This task was changed by someone else. Refresh and try again.', {
      currentVersion: existing.version,
    });
  }

  const warnings = [];
  const activityMeta = {};

  if (input.status && input.status !== existing.status) {
    // Implements Product Spec §4.1 — fixed transitions; Member cannot skip TODO->DONE,
    // Admin can but it's recorded distinctly as an override.
    const { allowed, isAdminOverride } = evaluateTransition(existing.status, input.status, actor.role);
    if (!allowed) {
      throw new ValidationError(`Cannot transition task from ${existing.status} to ${input.status}`);
    }
    if (isAdminOverride) activityMeta.adminOverride = true;

    // Implements Product Spec §4.2 — moving forward with an unresolved (non-circular)
    // blocker is allowed, but surfaced as a non-blocking warning, never a rejection.
    if (isForwardWorkflowMove(existing.status, input.status)) {
      const unresolvedBlockers = await getUnresolvedBlockers(id);
      if (unresolvedBlockers.length > 0) {
        warnings.push({
          type: 'UNRESOLVED_DEPENDENCY',
          message: `This task has ${unresolvedBlockers.length} unfinished blocking dependency(ies).`,
          blockers: unresolvedBlockers.map((t) => ({ id: t.id, title: t.title, status: t.status })),
        });
      }
    }
  }

  // Implements Product Spec §4.2 — assignee overload warning, warn don't block.
  if (input.assigneeId && input.assigneeId !== existing.assigneeId) {
    const overloaded = await isAssigneeOverloaded(input.assigneeId, input.dueDate ?? existing.dueDate);
    if (overloaded) {
      warnings.push({
        type: 'ASSIGNEE_OVERLOADED',
        message: `This assignee already has ${config.overloadThreshold}+ active tasks due this week.`,
      });
    }
  }

  const { version: _ignoredVersion, ...rest } = input;
  const updated = await prisma.task.update({
    where: { id },
    data: {
      ...rest,
      dueDate: rest.dueDate === undefined ? undefined : rest.dueDate ? new Date(rest.dueDate) : null,
      version: { increment: 1 },
    },
  });

  await logActivity('TASK', id, actor.id, 'updated', {
    changes: Object.keys(rest),
    ...activityMeta,
  });

  if (input.status && input.status !== existing.status) {
    eventBus.emit(DomainEvents.TASK_STATUS_CHANGED, {
      task: updated,
      actorId: actor.id,
      fromStatus: existing.status,
      toStatus: input.status,
    });
  }
  if (input.assigneeId && input.assigneeId !== existing.assigneeId) {
    eventBus.emit(DomainEvents.TASK_ASSIGNED, { task: updated, assigneeId: input.assigneeId, actorId: actor.id });
  }

  return { task: updated, warnings };
}

export async function remove(id) {
  await prisma.taskRelation.deleteMany({ where: { OR: [{ taskId: id }, { relatedTaskId: id }] } });
  await prisma.task.delete({ where: { id } });
}

async function getAllRelationEdges() {
  // Small-scale dataset for this product (team-sized tool, Product Spec framing) — a full
  // table scan for cycle-checking is acceptable; documented as a scale tradeoff, not
  // reworked into a recursive CTE, to keep the check portable and simple to unit-test.
  return prisma.taskRelation.findMany({ select: { taskId: true, relatedTaskId: true } });
}

// Implements Product Spec §4.2 — cycle rejected outright at creation time (direct and
// transitive), run inside the same transaction as the insert.
export async function addRelation(sourceTaskId, relatedTaskId) {
  if (sourceTaskId === relatedTaskId) {
    throw new ValidationError('A task cannot depend on itself');
  }
  const [source, target] = await Promise.all([
    prisma.task.findUnique({ where: { id: sourceTaskId }, include: { project: true } }),
    resolveTaskReference(relatedTaskId),
  ]);
  if (!source || !target) throw new NotFoundError('Task not found');

  return prisma.$transaction(async (tx) => {
    const edges = await tx.taskRelation.findMany({ select: { taskId: true, relatedTaskId: true } });
    if (wouldCreateCycle(edges, sourceTaskId, target.id)) {
      throw new ConflictError('This dependency would create a circular reference and was rejected.');
    }
    return tx.taskRelation.create({ data: { taskId: sourceTaskId, relatedTaskId: target.id } });
  });
}

async function resolveTaskReference(taskRef) {
  const trimmed = String(taskRef).trim();
  if (!trimmed) return null;
  if (/^[0-9]+$/.test(trimmed)) {
    return prisma.task.findUnique({ where: { shortId: Number(trimmed) } });
  }
  return prisma.task.findUnique({ where: { id: trimmed } });
}

export async function removeRelation(relationId) {
  await prisma.taskRelation.delete({ where: { id: relationId } });
}

// A task's unresolved blockers = tasks that block it (blockedByRelations) and are not DONE.
export async function getUnresolvedBlockers(taskId) {
  const relations = await prisma.taskRelation.findMany({
    where: { relatedTaskId: taskId },
    include: { task: true },
  });
  return relations.map((r) => r.task).filter((t) => t.status !== 'DONE');
}

async function isAssigneeOverloaded(assigneeId, referenceDate) {
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  const weekStart = new Date(ref);
  weekStart.setDate(ref.getDate() - ref.getDay());
  weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 7);

  const count = await prisma.task.count({
    where: {
      assigneeId,
      status: { in: ['TODO', 'IN_PROGRESS', 'IN_REVIEW'] },
      dueDate: { gte: weekStart, lt: weekEnd },
    },
  });
  return count >= config.overloadThreshold;
}

async function logActivity(entityType, entityId, actorId, action, metadata = {}) {
  // ActivityLog is insert-only — no update/delete method is ever exposed (Product Spec §5.2).
  return prisma.activityLog.create({ data: { entityType, entityId, actorId, action, metadata } });
}
