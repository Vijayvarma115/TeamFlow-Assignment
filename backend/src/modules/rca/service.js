import { prisma } from '../../common/prisma.js';
import { NotFoundError, ForbiddenError, ValidationError, ConflictError } from '../../common/errors.js';
import { resolveReviewCycle } from './reviewCycleLogic.js';
import { eventBus, DomainEvents } from '../../events/bus.js';

const SECTION_TYPES = ['TIMELINE', 'CONTRIBUTING_FACTORS', 'CORRECTIVE_ACTIONS', 'PREVENTIVE_MEASURES'];

export async function create(projectId, actor, input) {
  return prisma.$transaction(async (tx) => {
    const rca = await tx.rca.create({
      data: {
        projectId,
        taskId: input.taskId || null,
        title: input.title,
        severity: input.severity || 'MEDIUM',
        status: 'DRAFT',
        createdById: actor.id,
      },
    });
    await tx.rcaSection.createMany({
      data: SECTION_TYPES.map((type, order) => ({ rcaId: rca.id, type, content: '', order })),
    });
    await tx.activityLog.create({ data: { entityType: 'RCA', entityId: rca.id, actorId: actor.id, action: 'created', metadata: {} } });
    return rca;
  });
}

export async function getById(id) {
  const rca = await prisma.rca.findUnique({
    where: { id },
    include: {
      sections: { orderBy: { order: 'asc' } },
      reviewers: { include: { user: true }, orderBy: { cycle: 'asc' } },
      reviews: { include: { reviewer: true }, orderBy: { createdAt: 'asc' } },
      createdBy: true,
    },
  });
  if (!rca) throw new NotFoundError('RCA not found');
  return rca;
}

function assertEditable(rca) {
  if (!['DRAFT', 'CHANGES_REQUESTED'].includes(rca.status)) {
    throw new ForbiddenError('This RCA can only be edited while in DRAFT or CHANGES_REQUESTED');
  }
}

export async function updateSection(rcaId, actor, sectionId, input) {
  const rca = await prisma.rca.findUnique({ where: { id: rcaId } });
  if (!rca) throw new NotFoundError('RCA not found');
  if (rca.createdById !== actor.id && actor.role !== 'ADMIN') {
    throw new ForbiddenError('Only the author may edit RCA sections');
  }
  assertEditable(rca);
  return prisma.rcaSection.update({ where: { id: sectionId }, data: { content: input.content } });
}

// Implements Product Spec §4.3 — submitting starts (or restarts) a review cycle. Previous
// cycles' RcaReviewer/Review rows are cycle-scoped and never overwritten.
export async function submit(rcaId, actor, { reviewerIds }) {
  const rca = await prisma.rca.findUnique({ where: { id: rcaId } });
  if (!rca) throw new NotFoundError('RCA not found');
  if (rca.createdById !== actor.id && actor.role !== 'ADMIN') {
    throw new ForbiddenError('Only the author may submit this RCA');
  }
  if (!['DRAFT', 'CHANGES_REQUESTED'].includes(rca.status)) {
    throw new ValidationError(`Cannot submit an RCA in status ${rca.status}`);
  }

  const isResubmission = rca.status === 'CHANGES_REQUESTED';
  const nextCycle = isResubmission ? rca.reviewCycle + 1 : rca.reviewCycle;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.rcaReviewer.createMany({
      data: reviewerIds.map((userId) => ({ rcaId, userId, cycle: nextCycle, status: 'PENDING' })),
      skipDuplicates: true,
    });
    return tx.rca.update({ where: { id: rcaId }, data: { status: 'IN_REVIEW', reviewCycle: nextCycle } });
  });

  await prisma.activityLog.create({
    data: { entityType: 'RCA', entityId: rcaId, actorId: actor.id, action: 'submitted', metadata: { cycle: nextCycle, reviewerIds } },
  });

  eventBus.emit(DomainEvents.RCA_SUBMITTED, { rca: updated, reviewerIds });
  return updated;
}

// Implements Product Spec §4.3 — resolution only happens once every assigned reviewer in
// the current cycle has decided; a rejection sends it to CHANGES_REQUESTED, never CLOSED.
export async function submitReview(rcaId, actor, { decision, comment }) {
  const rca = await prisma.rca.findUnique({ where: { id: rcaId } });
  if (!rca) throw new NotFoundError('RCA not found');
  if (rca.status !== 'IN_REVIEW') throw new ValidationError('This RCA is not currently open for review');

  const slot = await prisma.rcaReviewer.findFirst({ where: { rcaId, userId: actor.id, cycle: rca.reviewCycle } });
  if (!slot) throw new ForbiddenError('You are not an assigned reviewer for this RCA cycle');
  if (slot.status === 'DECIDED') throw new ConflictError('You have already recorded a decision for this cycle');

  const result = await prisma.$transaction(async (tx) => {
    await tx.review.create({ data: { rcaId, reviewerId: actor.id, cycle: rca.reviewCycle, decision, comment } });
    await tx.rcaReviewer.update({ where: { id: slot.id }, data: { status: 'DECIDED' } });

    const cycleReviewers = await tx.rcaReviewer.findMany({ where: { rcaId, cycle: rca.reviewCycle } });
    const cycleReviews = await tx.review.findMany({ where: { rcaId, cycle: rca.reviewCycle } });
    const reviewerView = cycleReviewers.map((r) => ({
      status: r.status,
      decision: cycleReviews.find((rv) => rv.reviewerId === r.userId)?.decision,
    }));
    const outcome = resolveReviewCycle(reviewerView); // 'IN_REVIEW' | 'CLOSED' | 'CHANGES_REQUESTED'

    let updatedRca = rca;
    if (outcome !== 'IN_REVIEW') {
      updatedRca = await tx.rca.update({
        where: { id: rcaId },
        data: { status: outcome, closedAt: outcome === 'CLOSED' ? new Date() : null },
      });
    }
    return { updatedRca, outcome };
  });

  await prisma.activityLog.create({
    data: { entityType: 'RCA', entityId: rcaId, actorId: actor.id, action: 'reviewed', metadata: { decision, outcome: result.outcome } },
  });

  eventBus.emit(DomainEvents.RCA_REVIEW_DECISION, { rca: result.updatedRca, decision, reviewerId: actor.id });
  return result.updatedRca;
}

// Implements Product Spec §4.3 — reassigning a still-pending reviewer never discards
// decisions already made by other reviewers in the same cycle.
export async function reassignReviewer(rcaId, oldUserId, { newUserId }) {
  const rca = await prisma.rca.findUnique({ where: { id: rcaId } });
  if (!rca) throw new NotFoundError('RCA not found');
  const slot = await prisma.rcaReviewer.findFirst({ where: { rcaId, userId: oldUserId, cycle: rca.reviewCycle } });
  if (!slot) throw new NotFoundError('Reviewer slot not found for the current cycle');
  if (slot.status !== 'PENDING') {
    throw new ForbiddenError('Only a still-pending reviewer slot can be reassigned');
  }
  return prisma.rcaReviewer.update({ where: { id: slot.id }, data: { userId: newUserId } });
}

// Implements Product Spec §4.3 / §4.6 — used both for a manual Admin cancel and the
// system-triggered cancel on project archive (same mechanism, per Engineering Spec §2.4).
export async function cancelRca(rcaId, { reason, systemTriggered = false, actorId = null }) {
  const rca = await prisma.rca.findUnique({ where: { id: rcaId } });
  if (!rca) throw new NotFoundError('RCA not found');
  if (!['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED'].includes(rca.status)) {
    throw new ValidationError(`Cannot cancel an RCA in status ${rca.status}`);
  }

  const pendingReviewers = await prisma.rcaReviewer.findMany({
    where: { rcaId, cycle: rca.reviewCycle, status: 'PENDING' },
  });

  const updated = await prisma.rca.update({ where: { id: rcaId }, data: { status: 'CANCELLED', cancelReason: reason } });

  await prisma.activityLog.create({
    data: {
      entityType: 'RCA',
      entityId: rcaId,
      actorId: actorId || rca.createdById,
      action: systemTriggered ? 'system_cancelled' : 'cancelled',
      metadata: { reason },
    },
  });

  eventBus.emit(DomainEvents.RCA_CANCELLED, {
    rca: updated,
    pendingReviewerIds: pendingReviewers.map((r) => r.userId),
    reason,
  });

  return updated;
}

export async function listForProject(projectId) {
  return prisma.rca.findMany({ where: { projectId }, orderBy: { createdAt: 'desc' } });
}
