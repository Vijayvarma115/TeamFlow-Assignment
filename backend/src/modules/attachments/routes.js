import { Router } from 'express';
import express from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../common/errorHandler.js';
import { ForbiddenError } from '../../common/errors.js';
import { requireEntityMembership, resolveEntityProject } from '../../common/entityAccess.js';
import { getMembership } from '../../common/rbac.js';
import { getStorageProvider } from '../../common/storageProvider.js';
import * as attachmentsService from './service.js';

export const attachmentsRouter = Router();

const presignSchema = z.object({
  entityType: z.enum(['TASK', 'RCA']),
  entityId: z.string().uuid(),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  fileSize: z.number().int().positive(),
});

// Step 1 of the upload flow (Engineering Spec §3) — identical contract regardless of driver.
attachmentsRouter.post('/presign', asyncHandler(async (req, res) => {
  const input = presignSchema.parse(req.body);
  await requireEntityMembership(req, input.entityType, input.entityId);
  const target = await attachmentsService.presign(input);
  res.json(target);
}));

// Local-driver-only endpoint: under STORAGE_DRIVER=local, the "presigned URL" is this
// very route. Raw body parsing is scoped to just this path.
attachmentsRouter.put(
  '/local-upload/:fileKey',
  express.raw({ type: '*/*', limit: '10mb' }),
  asyncHandler(async (req, res) => {
    const provider = getStorageProvider();
    if (!provider.writeLocalUpload) {
      throw new ForbiddenError('Local upload endpoint is only available under STORAGE_DRIVER=local');
    }
    await provider.writeLocalUpload(req.params.fileKey, req.body);
    res.status(204).end();
  })
);

// Step 4 — authorization-checked against the parent entity's project membership before
// ever serving the file. Never a bare static path (Engineering Spec §7).
attachmentsRouter.get('/:id/download', asyncHandler(async (req, res) => {
  const attachment = await attachmentsService.getById(req.params.id);
  const { project } = await resolveEntityProject(attachment.entityType, attachment.entityId);
  const membership = await getMembership(project.id, req.user.id);
  if (!membership && req.user.role !== 'ADMIN') throw new ForbiddenError('Not a member of this project');

  const provider = getStorageProvider();
  const served = await provider.streamToResponse(attachment.fileKey, res, {
    fileName: attachment.fileName,
    mimeType: attachment.mimeType,
  });
  if (!served) res.status(404).json({ error: { code: 'NOT_FOUND', message: 'File no longer available' } });
}));

// Step 3 — mounted per-entity-type, same shape as comments.
const confirmSchema = z.object({
  fileKey: z.string().min(1),
  fileName: z.string().min(1),
  fileSize: z.number().int().positive(),
  mimeType: z.string().min(1),
});

export function buildEntityAttachmentsRouter(entityType) {
  const router = Router({ mergeParams: true });

  router.get('/', asyncHandler(async (req, res) => {
    await requireEntityMembership(req, entityType, req.params.entityId);
    res.json(await attachmentsService.listFor(entityType, req.params.entityId));
  }));

  router.post('/', asyncHandler(async (req, res) => {
    const { project } = await requireEntityMembership(req, entityType, req.params.entityId);
    if (project.status === 'ARCHIVED') throw new ForbiddenError('This project is archived; new writes are blocked');
    const input = confirmSchema.parse(req.body);
    const attachment = await attachmentsService.confirmUpload(entityType, req.params.entityId, req.user, input);
    res.status(201).json(attachment);
  }));

  return router;
}
