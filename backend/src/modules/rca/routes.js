import { Router } from 'express';
import { asyncHandler } from '../../common/errorHandler.js';
import { requireProjectMembership, requireActiveProject, requireProjectAdmin, isProjectAdmin, getMembership } from '../../common/rbac.js';
import { ForbiddenError, NotFoundError } from '../../common/errors.js';
import { prisma } from '../../common/prisma.js';
import {
  createRcaSchema, updateSectionSchema, submitRcaSchema, reviewDecisionSchema, reassignReviewerSchema, cancelRcaSchema,
} from './schemas.js';
import * as rcaService from './service.js';

// Mounted under /api/projects/:projectId/rcas
export const projectRcaRouter = Router({ mergeParams: true });

projectRcaRouter.get('/', requireProjectMembership, asyncHandler(async (req, res) => {
  res.json(await rcaService.listForProject(req.params.projectId));
}));

projectRcaRouter.post('/', requireProjectMembership, requireActiveProject, asyncHandler(async (req, res) => {
  const input = createRcaSchema.parse(req.body);
  const rca = await rcaService.create(req.params.projectId, req.user, input);
  res.status(201).json(rca);
}));

// Mounted under /api/rcas
export const rcaRouter = Router();

async function loadRcaContext(req) {
  const rca = await prisma.rca.findUnique({ where: { id: req.params.id } });
  if (!rca) throw new NotFoundError('RCA not found');
  const membership = await getMembership(rca.projectId, req.user.id);
  if (!membership && req.user.role !== 'ADMIN') throw new ForbiddenError('Not a member of this project');
  return { rca, membership };
}

rcaRouter.get('/:id', asyncHandler(async (req, res) => {
  await loadRcaContext(req);
  res.json(await rcaService.getById(req.params.id));
}));

rcaRouter.put('/:id', asyncHandler(async (req, res) => {
  const { rca } = await loadRcaContext(req);
  if (rca.createdById !== req.user.id && req.user.role !== 'ADMIN') {
    throw new ForbiddenError('Only the author may edit this RCA');
  }
  const { title, severity } = req.body;
  const updated = await prisma.rca.update({ where: { id: rca.id }, data: { ...(title && { title }), ...(severity && { severity }) } });
  res.json(updated);
}));

rcaRouter.put('/:id/sections/:sectionId', asyncHandler(async (req, res) => {
  await loadRcaContext(req);
  const input = updateSectionSchema.parse(req.body);
  const section = await rcaService.updateSection(req.params.id, req.user, req.params.sectionId, input);
  res.json(section);
}));

rcaRouter.post('/:id/submit', asyncHandler(async (req, res) => {
  await loadRcaContext(req);
  const input = submitRcaSchema.parse(req.body);
  const rca = await rcaService.submit(req.params.id, req.user, input);
  res.json(rca);
}));

// Product Spec §4.5 — only an assigned reviewer, on their own pending assignment.
rcaRouter.post('/:id/reviews', asyncHandler(async (req, res) => {
  await loadRcaContext(req);
  const input = reviewDecisionSchema.parse(req.body);
  const rca = await rcaService.submitReview(req.params.id, req.user, input);
  res.json(rca);
}));

// Product Spec §4.5 — only Admin reassigns a pending reviewer.
rcaRouter.post('/:id/reviewers/:userId/reassign', asyncHandler(async (req, res) => {
  const { membership } = await loadRcaContext(req);
  if (!isProjectAdmin(req.user, membership)) throw new ForbiddenError('Admin access required');
  const input = reassignReviewerSchema.parse(req.body);
  const slot = await rcaService.reassignReviewer(req.params.id, req.params.userId, input);
  res.json(slot);
}));

// Product Spec §4.5 — only Admin cancels an RCA.
rcaRouter.post('/:id/cancel', asyncHandler(async (req, res) => {
  const { membership } = await loadRcaContext(req);
  if (!isProjectAdmin(req.user, membership)) throw new ForbiddenError('Admin access required');
  const input = cancelRcaSchema.parse(req.body);
  const rca = await rcaService.cancelRca(req.params.id, { reason: input.reason, actorId: req.user.id });
  res.json(rca);
}));
