import { describe, it, expect, beforeEach, afterAll } from '@jest/globals';
import { prisma } from '../../src/common/prisma.js';
import * as tasksService from '../../src/modules/tasks/service.js';
import { resetDb, createUser } from './helpers.js';

describe('Task workflow warnings (integration)', () => {
  let project;
  let admin;
  let blocker;
  let blocked;

  beforeEach(async () => {
    await resetDb();
    admin = await createUser({ email: 'admin@test.dev', role: 'ADMIN' });
    blocker = await createUser({ email: 'blocker@test.dev' });
    blocked = await createUser({ email: 'blocked@test.dev' });
    project = await prisma.project.create({ data: { name: 'Test Project', ownerId: admin.id } });
  });

  afterAll(async () => prisma.$disconnect());

  it('returns a warning when a blocked task is moved forward in the workflow', async () => {
    const source = await prisma.task.create({
      data: {
        projectId: project.id,
        title: 'Upstream blocker',
        status: 'TODO',
        assigneeId: blocker.id,
        position: 0,
      },
    });
    const task = await prisma.task.create({
      data: {
        projectId: project.id,
        title: 'Blocked work item',
        status: 'IN_PROGRESS',
        assigneeId: blocked.id,
        position: 1,
      },
    });

    await prisma.taskRelation.create({ data: { taskId: source.id, relatedTaskId: task.id } });

    const result = await tasksService.update(task.id, admin, { status: 'IN_REVIEW', version: task.version });

    expect(result.task.status).toBe('IN_REVIEW');
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatchObject({
      type: 'UNRESOLVED_DEPENDENCY',
      message: 'This task still has an unfinished blocker.',
    });
  });
});