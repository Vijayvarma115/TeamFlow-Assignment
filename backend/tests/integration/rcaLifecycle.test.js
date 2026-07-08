import { describe, it, expect, beforeEach, afterAll } from '@jest/globals';
import { prisma } from '../../src/common/prisma.js';
import * as rcaService from '../../src/modules/rca/service.js';
import { resetDb, createUser } from './helpers.js';

describe('RCA lifecycle (integration)', () => {
  let project;
  let author;
  let reviewerA;
  let reviewerB;

  beforeEach(async () => {
    await resetDb();
    author = await createUser({ email: 'author@test.dev' });
    reviewerA = await createUser({ email: 'reviewer-a@test.dev' });
    reviewerB = await createUser({ email: 'reviewer-b@test.dev' });
    project = await prisma.project.create({ data: { name: 'Test Project', ownerId: author.id } });
  });
  afterAll(async () => prisma.$disconnect());

  it('reproduces the mixed-decision scenario: one approve, one reject -> CHANGES_REQUESTED, not CLOSED', async () => {
    const rca = await rcaService.create(project.id, author, { title: 'Mixed decision RCA' });
    await rcaService.submit(rca.id, author, { reviewerIds: [reviewerA.id, reviewerB.id] });

    await rcaService.submitReview(rca.id, reviewerA, { decision: 'APPROVE', comment: 'Looks good' });
    const afterFirst = await rcaService.getById(rca.id);
    expect(afterFirst.status).toBe('IN_REVIEW'); // still waiting on reviewerB

    const afterSecond = await rcaService.submitReview(rca.id, reviewerB, { decision: 'REJECT', comment: 'Needs more detail' });
    expect(afterSecond.status).toBe('CHANGES_REQUESTED');
  });

  it('preserves review-cycle history across a resubmission instead of overwriting it', async () => {
    const rca = await rcaService.create(project.id, author, { title: 'Resubmission RCA' });
    await rcaService.submit(rca.id, author, { reviewerIds: [reviewerA.id] });
    await rcaService.submitReview(rca.id, reviewerA, { decision: 'REJECT', comment: 'Fix section 2' });

    await rcaService.submit(rca.id, author, { reviewerIds: [reviewerA.id] }); // cycle 2
    await rcaService.submitReview(rca.id, reviewerA, { decision: 'APPROVE', comment: 'Better now' });

    const finalRca = await rcaService.getById(rca.id);
    expect(finalRca.status).toBe('CLOSED');
    expect(finalRca.reviews).toHaveLength(2); // cycle 1's rejection is still there
    expect(finalRca.reviews.map((r) => r.decision)).toEqual(['REJECT', 'APPROVE']);
  });

  it('reassigning a pending reviewer does not discard another reviewer\'s existing decision', async () => {
    const rca = await rcaService.create(project.id, author, { title: 'Reassignment RCA' });
    await rcaService.submit(rca.id, author, { reviewerIds: [reviewerA.id, reviewerB.id] });
    await rcaService.submitReview(rca.id, reviewerA, { decision: 'APPROVE', comment: 'Fine by me' });

    const substitute = await createUser({ email: 'substitute@test.dev' });
    await rcaService.reassignReviewer(rca.id, reviewerB.id, { newUserId: substitute.id });

    const afterReassign = await rcaService.getById(rca.id);
    expect(afterReassign.reviews).toHaveLength(1);
    expect(afterReassign.reviews[0].reviewerId).toBe(reviewerA.id);
    expect(afterReassign.status).toBe('IN_REVIEW'); // substitute hasn't decided yet
  });
});
