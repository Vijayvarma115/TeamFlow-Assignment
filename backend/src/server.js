import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config } from './config/index.js';
import { requireAuth } from './common/authMiddleware.js';
import { errorHandler, notFoundHandler } from './common/errorHandler.js';
import { registerNotificationListeners } from './modules/notifications/listeners.js';
import { startEmailWorker } from './jobs/workers.js';

import { authRouter } from './modules/auth/routes.js';
import { usersRouter } from './modules/users/routes.js';
import { projectsRouter } from './modules/projects/routes.js';
import { projectTasksRouter, tasksRouter } from './modules/tasks/routes.js';
import { projectRcaRouter, rcaRouter } from './modules/rca/routes.js';
import { buildCommentsRouter } from './modules/comments/routes.js';
import { attachmentsRouter, buildEntityAttachmentsRouter } from './modules/attachments/routes.js';
import { notificationsRouter } from './modules/notifications/routes.js';
import { projectDashboardRouter, dashboardRouter, buildActivityRouter } from './modules/dashboard/routes.js';

// Domain event listeners must be registered before any request can emit events.
registerNotificationListeners();

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: config.frontendUrl, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  // Public
  app.use('/api/auth', authRouter);

  // Everything below requires a valid JWT (Engineering Spec §3).
  app.use('/api/users', requireAuth, usersRouter);
  app.use('/api/projects', requireAuth, projectsRouter);
  app.use('/api/projects/:projectId/tasks', requireAuth, projectTasksRouter);
  app.use('/api/tasks', requireAuth, tasksRouter);
  app.use('/api/tasks/:entityId/comments', requireAuth, buildCommentsRouter('TASK'));
  app.use('/api/tasks/:entityId/attachments', requireAuth, buildEntityAttachmentsRouter('TASK'));
  app.use('/api/tasks/:entityId/activity', requireAuth, buildActivityRouter('TASK'));

  app.use('/api/projects/:projectId/rcas', requireAuth, projectRcaRouter);
  app.use('/api/rcas/:entityId/comments', requireAuth, buildCommentsRouter('RCA'));
  app.use('/api/rcas/:entityId/attachments', requireAuth, buildEntityAttachmentsRouter('RCA'));
  app.use('/api/rcas/:entityId/activity', requireAuth, buildActivityRouter('RCA'));
  app.use('/api/rcas', requireAuth, rcaRouter);

  app.use('/api/attachments', requireAuth, attachmentsRouter);
  app.use('/api/notifications', requireAuth, notificationsRouter);
  app.use('/api/projects/:projectId/dashboard', requireAuth, projectDashboardRouter);
  app.use('/api/dashboard', requireAuth, dashboardRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

if (process.env.NODE_ENV !== 'test') {
  const app = createApp();
  app.listen(config.port, () => {
    // eslint-disable-next-line no-console
    console.log(`TeamFlow API listening on port ${config.port}`);
  });
  startEmailWorker();
}
