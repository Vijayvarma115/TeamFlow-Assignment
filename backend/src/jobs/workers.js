import { Worker } from 'bullmq';
import { connection } from './queue.js';
import { prisma } from '../common/prisma.js';
import { config } from '../config/index.js';
import { getEmailProvider } from '../common/emailProvider.js';

const SUBJECTS = {
  TASK_ASSIGNED: 'You were assigned a task',
  TASK_STATUS_CHANGED: 'A task you follow changed status',
  RCA_SUBMITTED: 'An RCA was submitted for your review',
  RCA_REVIEW_DECISION: 'Your RCA received a review decision',
  RCA_CANCELLED: 'An RCA review was cancelled',
  MENTIONED: 'You were mentioned in a comment',
};

function getEmailDomain(address) {
  const atIndex = address.lastIndexOf('@');
  return atIndex === -1 ? '' : address.slice(atIndex + 1).toLowerCase();
}

function getRedirectRecipient(address) {
  const redirectTo = config.email.redirectTo;
  if (!redirectTo) return null;

  const domains = config.email.redirectDomains;
  if (domains.length === 0) return redirectTo;

  const domain = getEmailDomain(address);
  const matches = domains.some((candidate) => domain === candidate || domain.endsWith(`.${candidate}`));
  return matches ? redirectTo : null;
}

function renderEmail(notification, { originalTo, redirectedTo } = {}) {
  const subject = SUBJECTS[notification.type] || 'TeamFlow notification';
  const redirectNote = redirectedTo && originalTo && redirectedTo !== originalTo
    ? `<p><strong>Originally intended for:</strong> ${originalTo}</p>`
    : '';
  const html = `${redirectNote}<p>${subject}</p><pre>${JSON.stringify(notification.payload, null, 2)}</pre>`;
  return { subject, html };
}

// Engineering Spec §1 "Defensive, idempotent workers": fetch the entity by ID at
// execution time and skip (never throw) if it's gone or already handled — a queued job
// can easily outlive the state it was created against.
export function startEmailWorker() {
  return new Worker(
    'email-delivery',
    async (job) => {
      const { notificationId } = job.data;
      const notification = await prisma.notification.findUnique({
        where: { id: notificationId },
        include: { user: true },
      });
      if (!notification) return; // gone — clean no-op
      if (notification.deliveryStatus !== 'PENDING') return; // already resolved, avoid double-send

      const emailProvider = getEmailProvider();
      try {
        const originalTo = notification.user.email;
        const redirectedTo = getRedirectRecipient(originalTo) || originalTo;
        const { subject, html } = renderEmail(notification, { originalTo, redirectedTo });
        await emailProvider.send({ to: redirectedTo, subject, html });
        await prisma.notification.update({ where: { id: notification.id }, data: { deliveryStatus: 'SENT' } });
      } catch (err) {
        // Known Limitation #2 (Product Spec §5.3) — a failed email is recorded as FAILED
        // and surfaced to the user, not retried forever in the background.
        // Keep the underlying provider error visible in the backend console so delivery
        // issues (for example, an unverified sender or recipient) can be diagnosed.
        // eslint-disable-next-line no-console
        console.error('[email-delivery] failed', err?.message || err);
        await prisma.notification.update({ where: { id: notification.id }, data: { deliveryStatus: 'FAILED' } });
      }
    },
    { connection }
  );
}
