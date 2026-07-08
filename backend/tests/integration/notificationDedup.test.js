import { describe, it, expect, beforeEach, afterAll } from '@jest/globals';
import { prisma } from '../../src/common/prisma.js';
import { notify } from '../../src/modules/notifications/service.js';
import { resetDb, createUser } from './helpers.js';

// Product Spec §4.4 / Engineering Spec §2.2 — firing the same event twice in quick
// succession must not duplicate either channel's delivery record, and the two channels
// dedupe INDEPENDENTLY (one of each is created, not one total).
describe('Notification dedup (integration)', () => {
  beforeEach(resetDb);
  afterAll(async () => prisma.$disconnect());

  it('creates exactly one IN_APP and one EMAIL row for a single event', async () => {
    const user = await createUser({ email: 'dedup-single@test.dev' });
    const created = await notify({ userId: user.id, type: 'TASK_ASSIGNED', entityId: 'task-1', payload: {} });
    expect(created).toHaveLength(2);
    expect(created.map((n) => n.channel).sort()).toEqual(['EMAIL', 'IN_APP']);

    const rows = await prisma.notification.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(2);
  });

  it('does not duplicate either channel when the same event fires twice in quick succession', async () => {
    const user = await createUser({ email: 'dedup-twice@test.dev' });
    await notify({ userId: user.id, type: 'TASK_ASSIGNED', entityId: 'task-1', payload: {} });
    await notify({ userId: user.id, type: 'TASK_ASSIGNED', entityId: 'task-1', payload: {} });

    const rows = await prisma.notification.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(2); // still one IN_APP + one EMAIL, not four
  });

  it('a distinct event (different entityId) still creates its own rows', async () => {
    const user = await createUser({ email: 'dedup-distinct@test.dev' });
    await notify({ userId: user.id, type: 'TASK_ASSIGNED', entityId: 'task-1', payload: {} });
    await notify({ userId: user.id, type: 'TASK_ASSIGNED', entityId: 'task-2', payload: {} });

    const rows = await prisma.notification.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(4);
  });

  it('never sends email to a user who opted out, but still creates the IN_APP row', async () => {
    const user = await prisma.user.create({
      data: { name: 'Opted Out', email: 'opted-out@test.dev', passwordHash: 'x', emailNotificationsEnabled: false },
    });
    const created = await notify({ userId: user.id, type: 'TASK_ASSIGNED', entityId: 'task-1', payload: {} });
    expect(created).toHaveLength(1);
    expect(created[0].channel).toBe('IN_APP');
  });
});
