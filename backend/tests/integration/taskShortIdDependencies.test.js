import { describe, it, expect, beforeEach, afterAll } from '@jest/globals';
import { prisma } from '../../src/common/prisma.js';
import * as tasksService from '../../src/modules/tasks/service.js';
import { resetDb, createUser } from './helpers.js';

describe('Short task IDs in dependency creation (integration)', () => {
  let project;
  let admin;

  beforeEach(async () => {
    await resetDb();
    admin = await createUser({ email: 'admin-short-id@test.dev', role: 'ADMIN' });
    project = await prisma.project.create({ data: { name: 'Short ID Project', ownerId: admin.id, taskIdBase: 100 } });
  });

  afterAll(async () => prisma.$disconnect());

  it('accepts the compact numeric task ID when creating a dependency', async () => {
    const blocker = await prisma.task.create({
      data: { projectId: project.id, title: 'Blocker', taskNumber: 1, shortId: 101, position: 0 },
    });
    const blocked = await prisma.task.create({
      data: { projectId: project.id, title: 'Blocked', taskNumber: 2, shortId: 102, position: 1 },
    });

    const relation = await tasksService.addRelation(blocked.id, String(blocker.shortId));

    expect(relation.taskId).toBe(blocked.id);
    expect(relation.relatedTaskId).toBe(blocker.id);
  });
});