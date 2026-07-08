import { Router } from 'express';
import { asyncHandler } from '../../common/errorHandler.js';
import { requireRole } from '../../common/authMiddleware.js';
import { requireProjectMembership, requireProjectAdmin } from '../../common/rbac.js';
import { createProjectSchema, updateProjectSchema, addMemberSchema } from './schemas.js';
import * as projectsService from './service.js';

export const projectsRouter = Router();

projectsRouter.get('/', asyncHandler(async (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const projects = await projectsService.listForUser(req.user, { includeArchived });
  res.json(projects);
}));

// Product Spec §4.5 — only an Admin creates projects.
projectsRouter.post('/', requireRole('ADMIN'), asyncHandler(async (req, res) => {
  const input = createProjectSchema.parse(req.body);
  const project = await projectsService.create(req.user.id, input);
  res.status(201).json(project);
}));

projectsRouter.get('/:id', requireProjectMembership, asyncHandler(async (req, res) => {
  const project = await projectsService.get(req.params.id);
  res.json(project);
}));

projectsRouter.put('/:id', requireProjectMembership, requireProjectAdmin, asyncHandler(async (req, res) => {
  const input = updateProjectSchema.parse(req.body);
  const project = await projectsService.update(req.params.id, input);
  res.json(project);
}));

projectsRouter.delete('/:id', requireProjectMembership, requireProjectAdmin, asyncHandler(async (req, res) => {
  // "Delete" in this product is archive — Product Spec §4.6 is explicit that nothing is
  // destroyed. A literal hard-delete endpoint isn't in the Product Spec's feature set.
  const project = await projectsService.update(req.params.id, { status: 'ARCHIVED' });
  res.json(project);
}));

projectsRouter.post('/:id/members', requireProjectMembership, requireProjectAdmin, asyncHandler(async (req, res) => {
  const input = addMemberSchema.parse(req.body);
  const membership = await projectsService.addMember(req.params.id, input);
  res.status(201).json(membership);
}));

projectsRouter.delete('/:id/members/:userId', requireProjectMembership, requireProjectAdmin, asyncHandler(async (req, res) => {
  await projectsService.removeMember(req.params.id, req.params.userId);
  res.status(204).end();
}));
