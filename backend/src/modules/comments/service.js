import sanitizeHtml from 'sanitize-html';
import { prisma } from '../../common/prisma.js';
import { eventBus, DomainEvents } from '../../events/bus.js';

// Engineering Spec §3 — the comment editor inserts mention tokens as
// `@[Display Name](userId)`. The server parses userIds out of that exact token, never
// regex-matching on display names (ambiguous when two members share a name).
const MENTION_TOKEN = /@\[[^\]]+\]\(([0-9a-fA-F-]{36})\)/g;

export function parseMentions(content) {
  const ids = new Set();
  let match;
  while ((match = MENTION_TOKEN.exec(content)) !== null) {
    ids.add(match[1]);
  }
  return Array.from(ids);
}

export async function list(entityType, entityId) {
  return prisma.comment.findMany({
    where: { entityType, entityId },
    include: { author: true },
    orderBy: { createdAt: 'asc' },
  });
}

export async function create(entityType, entityId, actor, content) {
  // XSS — Engineering Spec §7: comment content sanitized on render. We sanitize on write
  // too (defense in depth) so raw content stored is already safe to render anywhere.
  const clean = sanitizeHtml(content, { allowedTags: ['b', 'i', 'em', 'strong', 'a', 'code', 'pre'], allowedAttributes: { a: ['href'] } });
  const mentionedUserIds = parseMentions(content);

  const comment = await prisma.comment.create({
    data: { entityType, entityId, authorId: actor.id, content: clean, mentionedUserIds },
  });

  for (const mentionedUserId of mentionedUserIds) {
    eventBus.emit(DomainEvents.MENTIONED, {
      mentionedUserId,
      actorId: actor.id,
      entityType,
      entityId,
      excerpt: clean.slice(0, 140),
    });
  }

  await prisma.activityLog.create({
    data: { entityType, entityId, actorId: actor.id, action: 'commented', metadata: { commentId: comment.id } },
  });

  return comment;
}
