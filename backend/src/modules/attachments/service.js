import { prisma } from '../../common/prisma.js';
import { NotFoundError, ValidationError } from '../../common/errors.js';
import { getStorageProvider } from '../../common/storageProvider.js';
import { config } from '../../config/index.js';

// Engineering Spec §7 — MIME whitelist + 10MB max, type/size checks only (Product Spec
// §5.3.3 Known Limitation — no content inspection, by design for this version).
export function validateUpload({ mimeType, fileSize }) {
  if (!config.allowedMimeTypes.includes(mimeType)) {
    throw new ValidationError(`File type not allowed: ${mimeType}`);
  }
  if (fileSize > config.uploadMaxBytes) {
    throw new ValidationError(`File exceeds the ${config.uploadMaxBytes / (1024 * 1024)}MB limit`);
  }
}

export async function presign({ fileName, mimeType, fileSize }) {
  validateUpload({ mimeType, fileSize });
  const provider = getStorageProvider();
  return provider.createUploadTarget(fileName, mimeType);
}

export async function confirmUpload(entityType, entityId, actor, { fileKey, fileName, fileSize, mimeType }) {
  validateUpload({ mimeType, fileSize });
  return prisma.attachment.create({
    data: { entityType, entityId, fileKey, fileName, fileSize, mimeType, uploadedById: actor.id },
  });
}

export async function getById(id) {
  const attachment = await prisma.attachment.findUnique({ where: { id } });
  if (!attachment) throw new NotFoundError('Attachment not found');
  return attachment;
}

export async function listFor(entityType, entityId) {
  return prisma.attachment.findMany({ where: { entityType, entityId }, orderBy: { createdAt: 'desc' } });
}
