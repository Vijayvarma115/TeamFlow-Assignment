import { describe, it, expect } from '@jest/globals';
import { resolveReviewCycle } from '../../src/modules/rca/reviewCycleLogic.js';

describe('RCA review-cycle resolution (Product Spec §4.3)', () => {
  it('stays IN_REVIEW while any reviewer is still pending, even after a rejection', () => {
    const reviewers = [
      { status: 'DECIDED', decision: 'REJECT' },
      { status: 'PENDING' },
      { status: 'PENDING' },
    ];
    expect(resolveReviewCycle(reviewers)).toBe('IN_REVIEW');
  });

  it('resolves to CLOSED only once every reviewer has approved', () => {
    const reviewers = [
      { status: 'DECIDED', decision: 'APPROVE' },
      { status: 'DECIDED', decision: 'APPROVE' },
    ];
    expect(resolveReviewCycle(reviewers)).toBe('CLOSED');
  });

  it('reproduces the mixed-decision scenario verbatim: two reviewers, one approve one reject -> CHANGES_REQUESTED, not CLOSED', () => {
    const reviewers = [
      { status: 'DECIDED', decision: 'APPROVE' },
      { status: 'DECIDED', decision: 'REJECT' },
    ];
    expect(resolveReviewCycle(reviewers)).toBe('CHANGES_REQUESTED');
  });

  it('does not resolve early: a single rejection with others still pending never closes the door', () => {
    const reviewers = [
      { status: 'DECIDED', decision: 'REJECT' },
      { status: 'PENDING' },
    ];
    const outcome = resolveReviewCycle(reviewers);
    expect(outcome).not.toBe('CLOSED');
    expect(outcome).toBe('IN_REVIEW');
  });

  it('the seeded split-decision scenario (approve, reject, pending) stays IN_REVIEW', () => {
    const reviewers = [
      { status: 'DECIDED', decision: 'APPROVE' },
      { status: 'DECIDED', decision: 'REJECT' },
      { status: 'PENDING' },
    ];
    expect(resolveReviewCycle(reviewers)).toBe('IN_REVIEW');
  });
});
