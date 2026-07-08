import { prisma } from './prisma.js';
import { ForbiddenError, NotFoundError } from './errors.js';
import { asyncHandler } from './errorHandler.js';

// Implements Product Spec §4.5 (Permissions Matrix). A global User.role of ADMIN is
// treated as an Admin on every project they're a member of; ProjectMember.projectRole
// additionally carries OWNER for the project creator. "Admin" throughout the matrix means
// "global ADMIN OR project OWNER/ADMIN membership role" — see docs/DESIGN_DECISIONS.md.
export async function getMembership(projectId, userId) {
  return prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
}

export function isProjectAdmin(user, membership) {
  if (user.role === 'ADMIN') return true;
  return membership && ['OWNER', 'ADMIN'].includes(membership.projectRole);
}

export async function requireProjectMembership(req, _res, next) {
  try {
    const projectId = req.params.projectId || req.params.id;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundError('Project not found');
    const membership = await getMembership(projectId, req.user.id);
    if (!membership && req.user.role !== 'ADMIN') {
      throw new ForbiddenError('You are not a member of this project');
    }
    req.project = project;
    req.membership = membership;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireProjectAdmin(req, _res, next) {
  if (!isProjectAdmin(req.user, req.membership)) {
    return next(new ForbiddenError('Admin (or project owner) access required'));
  }
  next();
}

// Implements Engineering Spec §2.4 rule 1 — a single middleware applied to every
// task/comment/attachment/RCA WRITE route. Reads are never blocked.
export const requireActiveProject = asyncHandler(async (req, _res, next) => {
  const project = req.project ?? (await prisma.project.findUnique({ where: { id: req.params.projectId || req.params.id } }));
  if (!project) throw new NotFoundError('Project not found');
  if (project.status === 'ARCHIVED') {
    throw new ForbiddenError('This project is archived; new writes are blocked (Product Spec §4.6)');
  }
  next();
});
