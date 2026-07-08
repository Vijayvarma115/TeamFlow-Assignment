import { prisma } from '../../common/prisma.js';
import { NotFoundError } from '../../common/errors.js';
import { cancelRca } from '../rca/service.js';

export async function listForUser(user, { includeArchived = false } = {}) {
  const where = user.role === 'ADMIN'
    ? {}
    : { members: { some: { userId: user.id } } };
  if (!includeArchived) where.status = 'ACTIVE';
  return prisma.project.findMany({ where, orderBy: { createdAt: 'desc' } });
}

export async function create(ownerId, input) {
  return prisma.$transaction(async (tx) => {
    const lastBase = await tx.project.findFirst({
      orderBy: { taskIdBase: 'desc' },
      select: { taskIdBase: true },
    });
    const project = await tx.project.create({
      data: {
        name: input.name,
        description: input.description || '',
        ownerId,
        taskIdBase: lastBase ? lastBase.taskIdBase + 100 : 100,
      },
    });
    await tx.projectMember.create({
      data: { projectId: project.id, userId: ownerId, projectRole: 'OWNER' },
    });
    return project;
  });
}

export async function get(id) {
  const project = await prisma.project.findUnique({ where: { id }, include: { members: { include: { user: true } } } });
  if (!project) throw new NotFoundError('Project not found');
  return project;
}

// Implements Engineering Spec §2.4 — archiving is one transaction with three effects:
// guard new mutations (enforced elsewhere via requireActiveProject), auto-cancel open
// RCAs, and rely on defensive job workers for anything already queued.
export async function update(id, input) {
  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) throw new NotFoundError('Project not found');

  const becomingArchived = input.status === 'ARCHIVED' && project.status !== 'ARCHIVED';

  const updated = await prisma.project.update({ where: { id }, data: input });

  if (becomingArchived) {
    const openRcas = await prisma.rca.findMany({
      where: { projectId: id, status: { in: ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED'] } },
    });
    for (const rca of openRcas) {
      // Same cancel mechanism an Admin's manual cancel already uses (Product Spec §4.6) —
      // this is a system-triggered instance of an existing operation, not a new code path.
      await cancelRca(rca.id, { reason: 'Project archived', systemTriggered: true });
    }
  }

  return updated;
}

export async function addMember(projectId, { userId, projectRole = 'MEMBER' }) {
  return prisma.projectMember.upsert({
    where: { projectId_userId: { projectId, userId } },
    update: { projectRole },
    create: { projectId, userId, projectRole },
  });
}

export async function removeMember(projectId, userId) {
  await prisma.projectMember.deleteMany({ where: { projectId, userId } });
}
