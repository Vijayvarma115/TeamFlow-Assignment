import { EventEmitter } from 'node:events';

// Engineering Spec §1 — "in-process event emitter → BullMQ (Redis) for async work".
// Business logic (task service, RCA service) emits a domain event and moves on; listeners
// decide what notifications that event fans out into. This is what "single event pipeline"
// (Product Spec §2.4) means concretely: one emit call per business event, not one
// notification-creation call scattered through every service method.
export const eventBus = new EventEmitter();

export const DomainEvents = {
  TASK_ASSIGNED: 'TaskAssigned',
  TASK_STATUS_CHANGED: 'TaskStatusChanged',
  RCA_SUBMITTED: 'RcaSubmitted',
  RCA_REVIEW_DECISION: 'RcaReviewDecision',
  RCA_CANCELLED: 'RcaCancelled',
  MENTIONED: 'Mentioned',
};
