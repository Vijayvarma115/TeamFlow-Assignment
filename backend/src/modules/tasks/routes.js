import { Router } from 'express';
import { asyncHandler } from '../../common/errorHandler.js';
import { requireProjectMembership, requireProjectAdmin, requireActiveProject, isProjectAdmin, getMembership } from '../../common/rbac.js';
import { ForbiddenError, NotFoundError } from '../../common/errors.js';
import { prisma } from '../../common/prisma.js';
import { createTaskSchema, updateTaskSchema, createRelationSchema, taskFiltersSchema } from './schemas.js';
import * as tasksService from './service.js';

// Mounted under /api/projects/:projectId/tasks
export const projectTasksRouter = Router({ mergeParams: true });

projectTasksRouter.get('/', requireProjectMembership, asyncHandler(async (req, res) => {
  const filters = taskFiltersSchema.parse(req.query);
  const result = await tasksService.listForProject(req.params.projectId, filters);
  res.json(result);
}));

// Product Spec §4.5 — only Admin/Owner creates/edits any field on a task.
projectTasksRouter.post('/', requireProjectMembership, requireProjectAdmin, requireActiveProject, asyncHandler(async (req, res) => {
  const input = createTaskSchema.parse(req.body);
  const task = await tasksService.create(req.params.projectId, req.user, input);
  res.status(201).json(task);
}));

projectTasksRouter.get('/export', requireProjectMembership, asyncHandler(async (req, res) => {
  const filters = taskFiltersSchema.parse(req.query);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="tasks-export.csv"');
  res.write('id,title,status,priority,assignee,dueDate,createdAt\n');
  // Streamed against the full filtered dataset, not just the loaded page (Product Spec §5.1).
  for await (const task of tasksService.streamForExport(req.params.projectId, filters)) {
    const row = [
      task.id,
      csvEscape(task.title),
      task.status,
      task.priority,
      csvEscape(task.assignee?.name || ''),
      task.dueDate ? task.dueDate.toISOString() : '',
      task.createdAt.toISOString(),
    ].join(',');
    res.write(row + '\n');
  }
  res.end();
}));

function csvEscape(value) {
  if (value == null) return '';
  const str = String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// Mounted under /api/tasks
export const tasksRouter = Router();

async function loadTaskContext(req) {
  const task = await prisma.task.findUnique({ where: { id: req.params.id } });
  if (!task) throw new NotFoundError('Task not found');
  const membership = await getMembership(task.projectId, req.user.id);
  if (!membership && req.user.role !== 'ADMIN') throw new ForbiddenError('Not a member of this project');
  return { task, membership };
}

tasksRouter.get('/:id', asyncHandler(async (req, res) => {
  await loadTaskContext(req); // authorization check
  const task = await tasksService.getById(req.params.id);
  res.json(task);
}));

tasksRouter.put('/:id', asyncHandler(async (req, res) => {
  const { task, membership } = await loadTaskContext(req);
  const admin = isProjectAdmin(req.user, membership);
  const input = updateTaskSchema.parse(req.body);

  if (!admin) {
    // Product Spec §4.5 — a Member may only update the status of their OWN assigned task.
    const requestedKeys = Object.keys(input).filter((k) => k !== 'version');
    const onlyStatus = requestedKeys.length === 1 && requestedKeys[0] === 'status';
    if (!onlyStatus || task.assigneeId !== req.user.id) {
      throw new ForbiddenError('Members may only update the status of their own assigned task');
    }
  }
  const project = await prisma.project.findUnique({ where: { id: task.projectId } });
  if (project.status === 'ARCHIVED') throw new ForbiddenError('This project is archived; new writes are blocked');

  const result = await tasksService.update(req.params.id, req.user, input);
  res.json(result);
}));

tasksRouter.delete('/:id', asyncHandler(async (req, res) => {
  const { task, membership } = await loadTaskContext(req);
  if (!isProjectAdmin(req.user, membership)) throw new ForbiddenError('Admin access required');
  await tasksService.remove(task.id);
  res.status(204).end();
}));

// Product Spec §4.5 — only Admin/Owner creates a task dependency (incl. cross-project).
tasksRouter.post('/:id/relations', asyncHandler(async (req, res) => {
  const { membership } = await loadTaskContext(req);
  if (!isProjectAdmin(req.user, membership)) throw new ForbiddenError('Admin access required');
  const input = createRelationSchema.parse(req.body);
  const relation = await tasksService.addRelation(req.params.id, input.relatedTaskId);
  res.status(201).json(relation);
}));

tasksRouter.delete('/:id/relations/:relationId', asyncHandler(async (req, res) => {
  const { membership } = await loadTaskContext(req);
  if (!isProjectAdmin(req.user, membership)) throw new ForbiddenError('Admin access required');
  await tasksService.removeRelation(req.params.relationId);
  res.status(204).end();
}));
