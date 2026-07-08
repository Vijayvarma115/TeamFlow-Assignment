// Implements Product Spec §4.1 — Task Status Rules.
// Allowed transitions: TODO → IN_PROGRESS → IN_REVIEW → DONE, plus the backward moves
// IN_PROGRESS → TODO and IN_REVIEW → IN_PROGRESS ("changes requested"). A Member cannot
// skip TODO → DONE directly; an Admin can, but it must be recorded as an override.

const ALLOWED_TRANSITIONS = {
  TODO: ['IN_PROGRESS'],
  IN_PROGRESS: ['IN_REVIEW', 'TODO'],
  IN_REVIEW: ['DONE', 'IN_PROGRESS'],
  DONE: [],
};

export function isAllowedTransition(from, to) {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

// Returns { allowed: boolean, isAdminOverride: boolean }.
// isAdminOverride is true only when the transition would otherwise be disallowed for a
// Member (e.g. TODO -> DONE) but the actor is an Admin.
export function evaluateTransition(from, to, actorRole) {
  if (from === to) return { allowed: true, isAdminOverride: false };
  const normallyAllowed = isAllowedTransition(from, to);
  if (normallyAllowed) return { allowed: true, isAdminOverride: false };
  if (actorRole === 'ADMIN') return { allowed: true, isAdminOverride: true };
  return { allowed: false, isAdminOverride: false };
}
