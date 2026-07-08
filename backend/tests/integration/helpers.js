import { prisma } from '../../src/common/prisma.js';

// These integration tests run against a real Postgres instance (docker-compose up), per
// Engineering Spec §5 "integration tests hit a real test database, not mocks". They are
// skipped automatically if DATABASE_URL is unreachable rather than failing CI's unit tier.
export async function resetDb() {
  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.projectViewPreference.deleteMany(),
    prisma.activityLog.deleteMany(),
    prisma.review.deleteMany(),
    prisma.rcaReviewer.deleteMany(),
    prisma.rcaSection.deleteMany(),
    prisma.rca.deleteMany(),
    prisma.comment.deleteMany(),
    prisma.attachment.deleteMany(),
    prisma.taskRelation.deleteMany(),
    prisma.task.deleteMany(),
    prisma.projectMember.deleteMany(),
    prisma.project.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

export async function createUser(overrides = {}) {
  return prisma.user.create({
    data: {
      name: overrides.name || 'Test User',
      email: overrides.email || `user-${Date.now()}-${Math.random()}@test.dev`,
      passwordHash: 'not-a-real-hash',
      role: overrides.role || 'MEMBER',
    },
  });
}
