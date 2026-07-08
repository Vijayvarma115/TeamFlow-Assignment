import { describe, it, expect, beforeEach, afterAll } from '@jest/globals';
import { prisma } from '../../src/common/prisma.js';
import * as projectsService from '../../src/modules/projects/service.js';
import * as rcaService from '../../src/modules/rca/service.js';
import { resetDb, createUser } from './helpers.js';

describe('Project archive cascade (integration)', () => {
  let owner;
  let reviewer;
  let project;

  beforeEach(async () => {
    await resetDb();
    owner = await createUser({ email: 'owner@test.dev', role: 'ADMIN' });
    reviewer = await createUser({ email: 'reviewer@test.dev' });
    project = await prisma.project.create({ data: { name: 'Archive Test', ownerId: owner.id } });
  });
  afterAll(async () => prisma.$disconnect());

  it('auto-cancels an open (IN_REVIEW) RCA when its project is archived', async () => {
    const rca = await rcaService.create(project.id, owner, { title: 'Should be cancelled' });
    await rcaService.submit(rca.id, owner, { reviewerIds: [reviewer.id] });

    await projectsService.update(project.id, { status: 'ARCHIVED' });

    const afterArchive = await rcaService.getById(rca.id);
    expect(afterArchive.status).toBe('CANCELLED');
    expect(afterArchive.cancelReason).toMatch(/archived/i);
  });

  it('creates a pending-reviewer notification for the cancelled RCA', async () => {
    const rca = await rcaService.create(project.id, owner, { title: 'Notify reviewer on cancel' });
    await rcaService.submit(rca.id, owner, { reviewerIds: [reviewer.id] });

    await projectsService.update(project.id, { status: 'ARCHIVED' });

    const notifications = await prisma.notification.findMany({ where: { userId: reviewer.id, type: 'RCA_CANCELLED' } });
    expect(notifications.length).toBeGreaterThan(0);
  });

  it('leaves an already-CLOSED RCA untouched by the cascade', async () => {
    const rca = await rcaService.create(project.id, owner, { title: 'Already closed' });
    await rcaService.submit(rca.id, owner, { reviewerIds: [reviewer.id] });
    await rcaService.submitReview(rca.id, reviewer, { decision: 'APPROVE', comment: 'Fine' });

    await projectsService.update(project.id, { status: 'ARCHIVED' });

    const afterArchive = await rcaService.getById(rca.id);
    expect(afterArchive.status).toBe('CLOSED');
  });
});
