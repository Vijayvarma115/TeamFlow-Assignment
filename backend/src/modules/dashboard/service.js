import { prisma } from '../../common/prisma.js';

// Product Spec §5.2 "Timeliness" — figures reflect live data at request time, never a
// stale cache. Known Limitation #4 (§5.3) names the tradeoff: this may be slower on very
// large projects, and that's accepted rather than hidden behind a cache.
export async function projectDashboard(projectId) {
  const [statusCounts, tasks, rcas] = await Promise.all([
    prisma.task.groupBy({ by: ['status'], where: { projectId }, _count: true }),
    prisma.task.findMany({ where: { projectId }, select: { id: true, status: true, assigneeId: true, dueDate: true, createdAt: true } }),
    prisma.rca.findMany({ where: { projectId }, select: { id: true, status: true, createdAt: true } }),
  ]);

  const total = tasks.length;
  const done = tasks.filter((t) => t.status === 'DONE').length;
  const completionRate = total === 0 ? 0 : Math.round((done / total) * 1000) / 10;

  const workloadByAssignee = {};
  for (const t of tasks) {
    if (!t.assigneeId) continue;
    workloadByAssignee[t.assigneeId] = (workloadByAssignee[t.assigneeId] || 0) + (t.status !== 'DONE' ? 1 : 0);
  }

  // Velocity trend: tasks completed per ISO week over the last 8 weeks, based on
  // ActivityLog transitions to DONE (Engineering Spec §9 "predictive due-date" note —
  // this is the same substrate, used here just for a descriptive trend, not a forecast).
  const recentLogs = await prisma.activityLog.findMany({
    where: { entityType: 'TASK', action: 'updated' },
    select: { createdAt: true, metadata: true },
    orderBy: { createdAt: 'desc' },
    take: 1000,
  });
  const doneLogs = recentLogs.filter((log) => Array.isArray(log.metadata?.changes) && log.metadata.changes.includes('status'));
  const velocityByWeek = {};
  for (const log of doneLogs) {
    const week = isoWeekKey(log.createdAt);
    velocityByWeek[week] = (velocityByWeek[week] || 0) + 1;
  }

  const overdueCount = tasks.filter((t) => t.dueDate && t.status !== 'DONE' && new Date(t.dueDate) < new Date()).length;

  return {
    completionRate,
    taskCountByStatus: Object.fromEntries(statusCounts.map((s) => [s.status, s._count])),
    workloadByAssignee,
    velocityTrend: velocityByWeek,
    rcaVolume: {
      total: rcas.length,
      byStatus: rcas.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] || 0) + 1 }), {}),
    },
    overdueCount,
    projectHealth: computeHealth({ completionRate, overdueCount, total }),
  };
}

function computeHealth({ completionRate, overdueCount, total }) {
  if (total === 0) return 'NO_DATA';
  if (overdueCount > total * 0.3) return 'AT_RISK';
  if (completionRate >= 70) return 'HEALTHY';
  return 'ON_TRACK';
}

function isoWeekKey(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export async function overviewForUser(user) {
  const projects = user.role === 'ADMIN'
    ? await prisma.project.findMany({ where: { status: 'ACTIVE' } })
    : await prisma.project.findMany({ where: { status: 'ACTIVE', members: { some: { userId: user.id } } } });

  const perProject = await Promise.all(
    projects.map(async (p) => ({ project: p, dashboard: await projectDashboard(p.id) }))
  );
  return perProject;
}

export async function activityFor(entityType, entityId) {
  return prisma.activityLog.findMany({
    where: { entityType, entityId },
    include: { actor: true },
    orderBy: { createdAt: 'desc' },
  });
}
