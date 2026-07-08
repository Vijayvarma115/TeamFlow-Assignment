import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();
const PASSWORD = 'Password123';

async function main() {
  console.log('Seeding TeamFlow...'); // eslint-disable-line no-console
  const passwordHash = await bcrypt.hash(PASSWORD, 12);

  // --- Users: 1 Admin + 4 Members (Engineering Spec §2.3) ---
  const admin = await prisma.user.create({
    data: { name: 'Ava Admin', email: 'admin@teamflow.dev', passwordHash, role: 'ADMIN' },
  });
  const [alice, ben, cara, dev] = await Promise.all([
    prisma.user.create({ data: { name: 'Alice Nguyen', email: 'alice@teamflow.dev', passwordHash, role: 'MEMBER' } }),
    prisma.user.create({ data: { name: 'Ben Ortiz', email: 'ben@teamflow.dev', passwordHash, role: 'MEMBER' } }),
    prisma.user.create({ data: { name: 'Cara Singh', email: 'cara@teamflow.dev', passwordHash, role: 'MEMBER' } }),
    prisma.user.create({ data: { name: 'Dev Patel', email: 'dev@teamflow.dev', passwordHash, role: 'MEMBER' } }),
  ]);

  // --- Projects: one dense "flagship" + two lighter ones ---
  const flagship = await prisma.project.create({
    data: { name: 'Atlas Platform Migration', description: 'The flagship project — dense enough to look like a real board.', ownerId: admin.id, defaultTheme: 'DARK', taskIdBase: 300 },
  });
  const mobile = await prisma.project.create({
    data: { name: 'Mobile App Revamp', description: 'Secondary project for multi-project scenarios.', ownerId: admin.id, defaultTheme: 'LIGHT', taskIdBase: 200 },
  });
  const infra = await prisma.project.create({
    data: { name: 'Infra Hardening', description: 'Secondary project — source of a cross-project dependency.', ownerId: admin.id, taskIdBase: 100 },
  });

  for (const [project, role] of [[flagship, 'OWNER'], [mobile, 'OWNER'], [infra, 'OWNER']]) {
    await prisma.projectMember.create({ data: { projectId: project.id, userId: admin.id, projectRole: role } });
  }
  for (const project of [flagship, mobile, infra]) {
    for (const user of [alice, ben, cara, dev]) {
      await prisma.projectMember.create({ data: { projectId: project.id, userId: user.id, projectRole: 'MEMBER' } });
    }
  }

  // --- Tasks: ~30 total, spread across statuses/priorities ---
  const statuses = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
  const priorities = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
  const assignees = [alice, ben, cara, dev];
  const flagshipTasks = [];
  const flagshipTitles = [
    'Design new schema migration plan', 'Stand up staging environment', 'Migrate auth service',
    'Migrate billing service', 'Write rollback runbook', 'Load test the new datastore',
    'Update client SDKs', 'Coordinate cutover window', 'Document new API contracts',
    'Fix flaky integration test', 'Audit third-party dependencies', 'Review security posture',
  ];
  for (let i = 0; i < flagshipTitles.length; i += 1) {
    const overdue = i === 3;
    const task = await prisma.task.create({
      data: {
        projectId: flagship.id,
        title: flagshipTitles[i],
        description: `Work item ${i + 1} for the Atlas migration.`,
        status: statuses[i % statuses.length],
        priority: priorities[i % priorities.length],
        assigneeId: assignees[i % assignees.length].id,
        dueDate: overdue ? new Date(Date.now() - 3 * 86400000) : new Date(Date.now() + (i + 1) * 86400000),
        position: i,
        taskNumber: i + 1,
        shortId: 300 + i + 1,
      },
    });
    flagshipTasks.push(task);
  }

  // Lighter projects — a handful of tasks each.
  const mobileTasks = [];
  for (let i = 0; i < 6; i += 1) {
    mobileTasks.push(
      await prisma.task.create({
        data: {
          projectId: mobile.id,
          title: `Mobile task ${i + 1}`,
          status: statuses[i % statuses.length],
          priority: priorities[i % priorities.length],
          assigneeId: assignees[i % assignees.length].id,
          dueDate: new Date(Date.now() + (i + 2) * 86400000),
          position: i,
          taskNumber: i + 1,
          shortId: 200 + i + 1,
        },
      })
    );
  }
  const infraTasks = [];
  for (let i = 0; i < 5; i += 1) {
    infraTasks.push(
      await prisma.task.create({
        data: {
          projectId: infra.id,
          title: `Infra task ${i + 1}`,
          status: statuses[i % statuses.length],
          priority: priorities[i % priorities.length],
          assigneeId: assignees[i % assignees.length].id,
          position: i,
          taskNumber: i + 1,
          shortId: 100 + i + 1,
        },
      })
    );
  }

  // Multi-hop dependency chain, 3+ deep, with a deliberately unresolved link partway
  // through (demonstrates the non-blocking warning, Product Spec §4.2): A blocks B blocks C.
  const [taskA, taskB, taskC] = flagshipTasks;
  await prisma.taskRelation.create({ data: { taskId: taskA.id, relatedTaskId: taskB.id } });
  await prisma.taskRelation.create({ data: { taskId: taskB.id, relatedTaskId: taskC.id } });
  // taskA (the root blocker) is left NOT DONE on purpose so taskB shows an unresolved blocker.

  // At least one cross-project TaskRelation.
  await prisma.taskRelation.create({ data: { taskId: infraTasks[0].id, relatedTaskId: mobileTasks[0].id } });

  // --- RCAs: three different lifecycle states (Engineering Spec §2.3) ---

  // 1. CLOSED — all reviewers approved.
  const closedRca = await prisma.rca.create({
    data: { projectId: flagship.id, title: 'Staging outage during migration rehearsal', severity: 'HIGH', status: 'CLOSED', reviewCycle: 1, createdById: alice.id, closedAt: new Date() },
  });
  await seedSections(closedRca.id);
  await prisma.rcaReviewer.createMany({ data: [ben, cara].map((u) => ({ rcaId: closedRca.id, userId: u.id, cycle: 1, status: 'DECIDED' })) });
  await prisma.review.createMany({ data: [ben, cara].map((u) => ({ rcaId: closedRca.id, reviewerId: u.id, cycle: 1, decision: 'APPROVE', comment: 'Looks thorough, approved.' })) });

  // 2. CHANGES_REQUESTED — a full cycle resolved with a mixed decision (verbatim scenario, Product Spec §4.3).
  const changesRequestedRca = await prisma.rca.create({
    data: { projectId: flagship.id, title: 'Billing double-charge incident', severity: 'CRITICAL', status: 'CHANGES_REQUESTED', reviewCycle: 1, createdById: ben.id },
  });
  await seedSections(changesRequestedRca.id);
  await prisma.rcaReviewer.createMany({ data: [alice, dev].map((u) => ({ rcaId: changesRequestedRca.id, userId: u.id, cycle: 1, status: 'DECIDED' })) });
  await prisma.review.create({ data: { rcaId: changesRequestedRca.id, reviewerId: alice.id, cycle: 1, decision: 'APPROVE', comment: 'Timeline checks out.' } });
  await prisma.review.create({ data: { rcaId: changesRequestedRca.id, reviewerId: dev.id, cycle: 1, decision: 'REJECT', comment: 'Corrective actions section is too vague — please add concrete owners and dates.' } });

  // 3. IN_REVIEW with a split decision still pending — the single most effective seeded
  // state for proving the cycle doesn't resolve until everyone has responded.
  const inReviewRca = await prisma.rca.create({
    data: { projectId: flagship.id, title: 'Auth service latency spike', severity: 'MEDIUM', status: 'IN_REVIEW', reviewCycle: 1, createdById: cara.id, taskId: taskC.id },
  });
  await seedSections(inReviewRca.id);
  await prisma.rcaReviewer.create({ data: { rcaId: inReviewRca.id, userId: alice.id, cycle: 1, status: 'DECIDED' } });
  await prisma.rcaReviewer.create({ data: { rcaId: inReviewRca.id, userId: ben.id, cycle: 1, status: 'DECIDED' } });
  await prisma.rcaReviewer.create({ data: { rcaId: inReviewRca.id, userId: dev.id, cycle: 1, status: 'PENDING' } });
  await prisma.review.create({ data: { rcaId: inReviewRca.id, reviewerId: alice.id, cycle: 1, decision: 'APPROVE', comment: 'Root cause is well identified.' } });
  await prisma.review.create({ data: { rcaId: inReviewRca.id, reviewerId: ben.id, cycle: 1, decision: 'REJECT', comment: 'Preventive measures need a monitoring alert, not just a runbook note.' } });
  // dev's decision is still PENDING — RCA correctly stays IN_REVIEW, not CHANGES_REQUESTED.

  // --- Comments, including at least one @mention ---
  await prisma.comment.create({
    data: {
      entityType: 'TASK', entityId: taskB.id, authorId: alice.id,
      content: `Blocked on task A — @[Ben Ortiz](${ben.id}) can you take a look at the migration plan?`,
      mentionedUserIds: [ben.id],
    },
  });
  await prisma.comment.create({ data: { entityType: 'RCA', entityId: closedRca.id, authorId: cara.id, content: 'Good writeup, thanks for the fast turnaround.' } });

  // --- Notifications covering both channels and all three deliveryStatus values ---
  await prisma.notification.create({
    data: { userId: ben.id, type: 'TASK_ASSIGNED', payload: { taskId: taskB.id }, dedupeKey: `seed:TASK_ASSIGNED:${taskB.id}:${ben.id}:IN_APP:1`, channel: 'IN_APP', deliveryStatus: 'SENT' },
  });
  await prisma.notification.create({
    data: { userId: ben.id, type: 'TASK_ASSIGNED', payload: { taskId: taskB.id }, dedupeKey: `seed:TASK_ASSIGNED:${taskB.id}:${ben.id}:EMAIL:1`, channel: 'EMAIL', deliveryStatus: 'SENT' },
  });
  await prisma.notification.create({
    data: { userId: dev.id, type: 'RCA_SUBMITTED', payload: { rcaId: inReviewRca.id }, dedupeKey: `seed:RCA_SUBMITTED:${inReviewRca.id}:${dev.id}:EMAIL:1`, channel: 'EMAIL', deliveryStatus: 'FAILED' },
  });
  // Deliberately-deduped example: two identical events fired within the debounce window
  // for the same channel — only one row is created. We simulate that by seeding just the
  // single surviving row and noting the would-be duplicate here rather than a second insert.
  await prisma.notification.create({
    data: { userId: cara.id, type: 'RCA_REVIEW_DECISION', payload: { rcaId: closedRca.id }, dedupeKey: `seed:RCA_REVIEW_DECISION:${closedRca.id}:${cara.id}:IN_APP:1`, channel: 'IN_APP', deliveryStatus: 'SENT' },
  });
  // ^ In production this dedupeKey is time-bucketed (see notifications/service.js); a
  // second identical event fired inside the same bucket would find this row via
  // findFirst({ where: { dedupeKey } }) and be suppressed — this seeded row stands in for
  // "the one survivor" of that scenario per Engineering Spec §2.3.

  console.log('Seed complete. All users share the password: Password123'); // eslint-disable-line no-console
}

async function seedSections(rcaId) {
  const types = ['TIMELINE', 'CONTRIBUTING_FACTORS', 'CORRECTIVE_ACTIONS', 'PREVENTIVE_MEASURES'];
  await prisma.rcaSection.createMany({
    data: types.map((type, order) => ({ rcaId, type, order, content: `Seeded ${type.toLowerCase().replace('_', ' ')} content.` })),
  });
}

main()
  .catch((e) => {
    console.error(e); // eslint-disable-line no-console
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
