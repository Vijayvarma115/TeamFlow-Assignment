import { prisma } from '../../common/prisma.js';
import { emailQueue } from '../../jobs/queue.js';

// Gap-fill (Build Instructions rule 4): the spec's dedupeKey format
// `{eventType}:{entityId}:{recipientId}:{channel}` doesn't state a time boundary for
// "quick succession". We bucket into a 60s window so retries within that window dedupe
// but a genuinely later, distinct occurrence of the same event type still notifies.
// Logged in docs/DESIGN_DECISIONS.md.
const DEDUPE_WINDOW_MS = 60_000;

function buildDedupeKey(type, entityId, userId, channel) {
  const bucket = Math.floor(Date.now() / DEDUPE_WINDOW_MS);
  return `${type}:${entityId}:${userId}:${channel}:${bucket}`;
}

// Implements Product Spec §4.4 — one delivery record per applicable channel; in-app
// always, email unless the recipient opted out (never itself opt-out-able). Dedup is
// per-channel, not global (Engineering Spec §2.2).
export async function notify({ userId, type, entityId, payload }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return []; // defensive — recipient may no longer exist

  const channels = ['IN_APP'];
  if (user.emailNotificationsEnabled) channels.push('EMAIL');

  const created = [];
  for (const channel of channels) {
    const dedupeKey = buildDedupeKey(type, entityId, userId, channel);
    const existing = await prisma.notification.findFirst({ where: { dedupeKey } });
    if (existing) continue; // duplicate within the debounce window — suppressed

    const notification = await prisma.notification.create({
      data: {
        userId,
        type,
        payload,
        dedupeKey,
        channel,
        // IN_APP has no further delivery step, so it's SENT the instant it's written.
        // EMAIL starts PENDING until the worker actually attempts it.
        deliveryStatus: channel === 'IN_APP' ? 'SENT' : 'PENDING',
      },
    });
    created.push(notification);

    if (channel === 'EMAIL') {
      await emailQueue.add('deliver', { notificationId: notification.id });
    }
  }
  return created;
}

export async function listForUser(userId, { page = 1, pageSize = 20 } = {}) {
  const [items, total] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.notification.count({ where: { userId } }),
  ]);
  return { items, total, page, pageSize };
}

export async function markRead(userId, notificationId) {
  const notification = await prisma.notification.findUnique({ where: { id: notificationId } });
  if (!notification || notification.userId !== userId) return null;
  return prisma.notification.update({ where: { id: notificationId }, data: { read: true } });
}
