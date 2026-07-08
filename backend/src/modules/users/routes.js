import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../common/errorHandler.js';
import { prisma } from '../../common/prisma.js';
import { requireProjectMembership } from '../../common/rbac.js';
import { serializeUser } from '../auth/service.js';

export const usersRouter = Router();

usersRouter.get('/me', asyncHandler(async (req, res) => {
  res.json(serializeUser(req.user));
}));

const prefsSchema = z.object({ emailNotificationsEnabled: z.boolean() });
const viewPreferenceSchema = z.object({ viewMode: z.enum(['kanban', 'list', 'calendar']) });

function serializeViewPreference(viewPreference) {
  return {
    projectId: viewPreference.projectId,
    viewMode: viewPreference.viewMode.toLowerCase(),
  };
}

usersRouter.patch('/me/notification-preferences', asyncHandler(async (req, res) => {
  const input = prefsSchema.parse(req.body);
  const updated = await prisma.user.update({ where: { id: req.user.id }, data: input });
  res.json(serializeUser(updated));
}));

usersRouter.get('/me/projects/:projectId/view-preference', requireProjectMembership, asyncHandler(async (req, res) => {
  const preference = await prisma.projectViewPreference.findUnique({
    where: {
      userId_projectId: {
        userId: req.user.id,
        projectId: req.params.projectId,
      },
    },
  });

  if (!preference) {
    return res.json({ projectId: req.params.projectId, viewMode: 'kanban' });
  }

  res.json(serializeViewPreference(preference));
}));

usersRouter.put('/me/projects/:projectId/view-preference', requireProjectMembership, asyncHandler(async (req, res) => {
  const input = viewPreferenceSchema.parse(req.body);
  const preference = await prisma.projectViewPreference.upsert({
    where: {
      userId_projectId: {
        userId: req.user.id,
        projectId: req.params.projectId,
      },
    },
    update: { viewMode: input.viewMode.toUpperCase() },
    create: {
      userId: req.user.id,
      projectId: req.params.projectId,
      viewMode: input.viewMode.toUpperCase(),
    },
  });

  res.json(serializeViewPreference(preference));
}));
