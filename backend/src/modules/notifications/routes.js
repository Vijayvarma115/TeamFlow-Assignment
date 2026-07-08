import { Router } from 'express';
import { asyncHandler } from '../../common/errorHandler.js';
import * as notificationsService from './service.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', asyncHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  const pageSize = Number(req.query.pageSize || 20);
  const result = await notificationsService.listForUser(req.user.id, { page, pageSize });
  res.json(result);
}));

notificationsRouter.patch('/:id/read', asyncHandler(async (req, res) => {
  const updated = await notificationsService.markRead(req.user.id, req.params.id);
  if (!updated) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found' } });
  res.json(updated);
}));
