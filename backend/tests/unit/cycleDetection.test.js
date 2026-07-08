import { describe, it, expect } from '@jest/globals';
import { wouldCreateCycle } from '../../src/modules/tasks/cycleDetection.js';

describe('Dependency cycle prevention (Product Spec §4.2)', () => {
  it('rejects a task depending on itself', () => {
    expect(wouldCreateCycle([], 'A', 'A')).toBe(true);
  });

  it('allows a fresh, non-conflicting dependency', () => {
    const edges = [];
    expect(wouldCreateCycle(edges, 'A', 'B')).toBe(false);
  });

  it('rejects a direct cycle: A blocks B, then B would block A', () => {
    const edges = [{ taskId: 'A', relatedTaskId: 'B' }];
    expect(wouldCreateCycle(edges, 'B', 'A')).toBe(true);
  });

  it('rejects a transitive cycle: A blocks B blocks C, then C would block A', () => {
    const edges = [
      { taskId: 'A', relatedTaskId: 'B' },
      { taskId: 'B', relatedTaskId: 'C' },
    ];
    expect(wouldCreateCycle(edges, 'C', 'A')).toBe(true);
  });

  it('allows a longer chain that does not loop back', () => {
    const edges = [
      { taskId: 'A', relatedTaskId: 'B' },
      { taskId: 'B', relatedTaskId: 'C' },
    ];
    expect(wouldCreateCycle(edges, 'C', 'D')).toBe(false);
  });

  it('does not falsely flag unrelated branches of the graph', () => {
    const edges = [
      { taskId: 'A', relatedTaskId: 'B' },
      { taskId: 'X', relatedTaskId: 'Y' },
    ];
    expect(wouldCreateCycle(edges, 'Y', 'X' /* would cycle within X/Y branch only */)).toBe(true);
    expect(wouldCreateCycle(edges, 'B', 'X' /* crosses branches, no cycle */)).toBe(false);
  });
});
