import { eventBus, DomainEvents } from '../../events/bus.js';
import { notify } from './service.js';

// Single event pipeline (Product Spec §2.4): every notification-worthy business event is
// emitted once by the owning service; this is the only place that fans events out into
// per-recipient notification rows.
export function registerNotificationListeners() {
  eventBus.on(DomainEvents.TASK_ASSIGNED, async ({ task, assigneeId, actorId }) => {
    if (!assigneeId || assigneeId === actorId) return;
    await notify({
      userId: assigneeId,
      type: 'TASK_ASSIGNED',
      entityId: task.id,
      payload: { taskId: task.id, title: task.title, projectId: task.projectId },
    });
  });

  eventBus.on(DomainEvents.TASK_STATUS_CHANGED, async ({ task, actorId, fromStatus, toStatus }) => {
    if (!task.assigneeId || task.assigneeId === actorId) return;
    await notify({
      userId: task.assigneeId,
      type: 'TASK_STATUS_CHANGED',
      entityId: task.id,
      payload: { taskId: task.id, title: task.title, fromStatus, toStatus },
    });
  });

  eventBus.on(DomainEvents.RCA_SUBMITTED, async ({ rca, reviewerIds }) => {
    for (const reviewerId of reviewerIds) {
      await notify({
        userId: reviewerId,
        type: 'RCA_SUBMITTED',
        entityId: rca.id,
        payload: { rcaId: rca.id, title: rca.title, cycle: rca.reviewCycle },
      });
    }
  });

  eventBus.on(DomainEvents.RCA_REVIEW_DECISION, async ({ rca, decision, reviewerId }) => {
    await notify({
      userId: rca.createdById,
      type: 'RCA_REVIEW_DECISION',
      entityId: rca.id,
      payload: { rcaId: rca.id, title: rca.title, decision, reviewerId, cycle: rca.reviewCycle },
    });
  });

  eventBus.on(DomainEvents.RCA_CANCELLED, async ({ rca, pendingReviewerIds, reason }) => {
    for (const reviewerId of pendingReviewerIds) {
      await notify({
        userId: reviewerId,
        type: 'RCA_CANCELLED',
        entityId: rca.id,
        payload: { rcaId: rca.id, title: rca.title, reason },
      });
    }
  });

  eventBus.on(DomainEvents.MENTIONED, async ({ mentionedUserId, actorId, entityType, entityId, excerpt }) => {
    if (mentionedUserId === actorId) return;
    await notify({
      userId: mentionedUserId,
      type: 'MENTION',
      entityId,
      payload: { entityType, entityId, excerpt },
    });
  });
}
