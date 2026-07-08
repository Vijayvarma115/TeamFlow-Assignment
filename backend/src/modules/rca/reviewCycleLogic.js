// Implements Product Spec §4.3 — the system only decides the outcome of a review cycle
// once EVERY assigned reviewer has recorded a decision. A single rejection with others
// still pending does not close the door early; once everyone has responded, any rejection
// sends it to CHANGES_REQUESTED rather than CLOSED.
//
// `reviewers` is an array of { status: 'PENDING' | 'DECIDED', decision?: 'APPROVE' | 'REJECT' }
// for a single review cycle. Returns 'IN_REVIEW' (still waiting), 'CLOSED', or
// 'CHANGES_REQUESTED'.
export function resolveReviewCycle(reviewers) {
  if (reviewers.length === 0) return 'IN_REVIEW';
  const anyPending = reviewers.some((r) => r.status === 'PENDING');
  if (anyPending) return 'IN_REVIEW';
  const anyReject = reviewers.some((r) => r.decision === 'REJECT');
  return anyReject ? 'CHANGES_REQUESTED' : 'CLOSED';
}
