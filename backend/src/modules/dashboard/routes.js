import { Router } from 'express';
import { asyncHandler } from '../../common/errorHandler.js';
import { requireProjectMembership } from '../../common/rbac.js';
import { requireEntityMembership } from '../../common/entityAccess.js';
import * as dashboardService from './service.js';

// Mounted under /api/projects/:projectId/dashboard
export const projectDashboardRouter = Router({ mergeParams: true });
projectDashboardRouter.get('/', requireProjectMembership, asyncHandler(async (req, res) => {
  res.json(await dashboardService.projectDashboard(req.params.projectId));
}));

// Mounted under /api/dashboard
export const dashboardRouter = Router();
dashboardRouter.get('/overview', asyncHandler(async (req, res) => {
  res.json(await dashboardService.overviewForUser(req.user));
}));

// Mounted per-entity-type under /api/{tasks|rcas}/:entityId/activity
export function buildActivityRouter(entityType) {
  const router = Router({ mergeParams: true });
  router.get('/', asyncHandler(async (req, res) => {
    await requireEntityMembership(req, entityType, req.params.entityId);
    res.json(await dashboardService.activityFor(entityType, req.params.entityId));
  }));
  return router;
}
