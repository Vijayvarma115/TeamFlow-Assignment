import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../common/errorHandler.js';
import { ForbiddenError } from '../../common/errors.js';
import { requireEntityMembership } from '../../common/entityAccess.js';
import * as commentsService from './service.js';

const createCommentSchema = z.object({ content: z.string().min(1).max(10_000) });

// Product Spec §2.2/§2.3 — comments available on both tasks and RCAs, same mechanism.
export function buildCommentsRouter(entityType) {
  const router = Router({ mergeParams: true });

  router.get('/', asyncHandler(async (req, res) => {
    await requireEntityMembership(req, entityType, req.params.entityId);
    res.json(await commentsService.list(entityType, req.params.entityId));
  }));

  router.post('/', asyncHandler(async (req, res) => {
    const { project } = await requireEntityMembership(req, entityType, req.params.entityId);
    if (project.status === 'ARCHIVED') throw new ForbiddenError('This project is archived; new writes are blocked');
    const input = createCommentSchema.parse(req.body);
    const comment = await commentsService.create(entityType, req.params.entityId, req.user, input.content);
    res.status(201).json(comment);
  }));

  return router;
}
