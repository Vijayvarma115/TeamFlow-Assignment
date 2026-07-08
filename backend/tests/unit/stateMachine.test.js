import { describe, it, expect } from '@jest/globals';
import { evaluateTransition } from '../../src/modules/tasks/stateMachine.js';

describe('Task state machine (Product Spec §4.1)', () => {
  it('allows the forward happy path for a Member', () => {
    expect(evaluateTransition('TODO', 'IN_PROGRESS', 'MEMBER')).toEqual({ allowed: true, isAdminOverride: false });
    expect(evaluateTransition('IN_PROGRESS', 'IN_REVIEW', 'MEMBER')).toEqual({ allowed: true, isAdminOverride: false });
    expect(evaluateTransition('IN_REVIEW', 'DONE', 'MEMBER')).toEqual({ allowed: true, isAdminOverride: false });
  });

  it('allows the two backward moves for a Member', () => {
    expect(evaluateTransition('IN_PROGRESS', 'TODO', 'MEMBER')).toEqual({ allowed: true, isAdminOverride: false });
    expect(evaluateTransition('IN_REVIEW', 'IN_PROGRESS', 'MEMBER')).toEqual({ allowed: true, isAdminOverride: false });
  });

  it('rejects a Member skipping TODO -> DONE directly', () => {
    expect(evaluateTransition('TODO', 'DONE', 'MEMBER')).toEqual({ allowed: false, isAdminOverride: false });
  });

  it('allows an Admin to skip TODO -> DONE, flagged as an override', () => {
    expect(evaluateTransition('TODO', 'DONE', 'ADMIN')).toEqual({ allowed: true, isAdminOverride: true });
  });

  it('rejects DONE -> anything (terminal state) even for a Member', () => {
    expect(evaluateTransition('DONE', 'TODO', 'MEMBER')).toEqual({ allowed: false, isAdminOverride: false });
  });

  it('allows DONE -> TODO for an Admin, flagged as an override', () => {
    expect(evaluateTransition('DONE', 'TODO', 'ADMIN')).toEqual({ allowed: true, isAdminOverride: true });
  });

  it('treats a same-status "transition" as a no-op, not an override', () => {
    expect(evaluateTransition('IN_PROGRESS', 'IN_PROGRESS', 'MEMBER')).toEqual({ allowed: true, isAdminOverride: false });
  });

  it('rejects IN_REVIEW -> TODO for a Member (not a defined transition)', () => {
    expect(evaluateTransition('IN_REVIEW', 'TODO', 'MEMBER')).toEqual({ allowed: false, isAdminOverride: false });
  });
});
