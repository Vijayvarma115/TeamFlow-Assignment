import { prisma } from './prisma.js';
import { NotFoundError, ForbiddenError } from './errors.js';
import { getMembership } from './rbac.js';

// Comments and attachments live on either a Task or an RCA (Engineering Spec §3's
// `/api/{entityType}/:entityId/...` routes). This resolves the parent project either way
// and checks membership, so both modules share one authorization path.
export async function resolveEntityProject(entityType, entityId) {
  if (entityType === 'TASK') {
    const task = await prisma.task.findUnique({ where: { id: entityId } });
    if (!task) throw new NotFoundError('Task not found');
    return { project: await prisma.project.findUnique({ where: { id: task.projectId } }), parent: task };
  }
  if (entityType === 'RCA') {
    const rca = await prisma.rca.findUnique({ where: { id: entityId } });
    if (!rca) throw new NotFoundError('RCA not found');
    return { project: await prisma.project.findUnique({ where: { id: rca.projectId } }), parent: rca };
  }
  throw new NotFoundError('Unknown entity type');
}

export async function requireEntityMembership(req, entityType, entityId) {
  const { project, parent } = await resolveEntityProject(entityType, entityId);
  const membership = await getMembership(project.id, req.user.id);
  if (!membership && req.user.role !== 'ADMIN') throw new ForbiddenError('Not a member of this project');
  return { project, parent, membership };
}
