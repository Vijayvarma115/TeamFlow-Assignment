// Implements Product Spec §4.2 — structural conflicts (cycles) are rejected outright.
// Postgres has no native constraint for "no cycles in this self-referencing graph"
// (Engineering Spec §2.2), so this is an application-level graph traversal.
//
// `edges` is an array of { taskId, relatedTaskId } meaning taskId BLOCKS relatedTaskId.
// Adding a new edge (sourceId blocks targetId) creates a cycle iff targetId can already
// reach sourceId through the existing graph (a chain of "blocks" edges) — direct
// (A blocks B, now B blocks A) or transitive (A blocks B blocks C, now C blocks A).
export function wouldCreateCycle(edges, sourceId, targetId) {
  if (sourceId === targetId) return true; // a task cannot depend on itself

  const adjacency = new Map();
  for (const { taskId, relatedTaskId } of edges) {
    if (!adjacency.has(taskId)) adjacency.set(taskId, []);
    adjacency.get(taskId).push(relatedTaskId);
  }

  // BFS from targetId — can we reach sourceId by following existing "blocks" edges?
  const visited = new Set([targetId]);
  const queue = [targetId];
  while (queue.length) {
    const current = queue.shift();
    if (current === sourceId) return true;
    for (const next of adjacency.get(current) || []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}
