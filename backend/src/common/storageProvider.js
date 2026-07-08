// Engineering Spec §1 — pluggable StorageProvider: local disk by default so
// `git clone && npm install && npm run dev` exercises uploads with zero external
// accounts (Product Spec §5.2 "Zero-friction local evaluation"), and an S3-compatible
// adapter (Cloudflare R2 recommended) selected via STORAGE_DRIVER=s3 for production.
// The interface is identical either way — callers never branch on which driver is active.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { v4 as uuid } from 'uuid';
import { config } from '../config/index.js';

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

class LocalStorageProvider {
  constructor() {
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }

  // Returns { fileKey, uploadUrl } — under local driver, uploadUrl is a route on
  // this same API (Engineering Spec §3 "Attachment upload/download flow").
  async createUploadTarget(fileName) {
    const fileKey = `${uuid()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    return {
      fileKey,
      uploadUrl: `/api/attachments/local-upload/${fileKey}`,
      method: 'PUT',
    };
  }

  async writeLocalUpload(fileKey, buffer) {
    await fsp.writeFile(path.join(UPLOAD_DIR, fileKey), buffer);
  }

  // Never a bare unauthenticated static path — the caller (attachments module) has
  // already authorized the requester against the parent entity before calling this.
  async streamToResponse(fileKey, res, { fileName, mimeType }) {
    const filePath = path.join(UPLOAD_DIR, fileKey);
    if (!fs.existsSync(filePath)) return false;
    res.setHeader('Content-Type', mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    fs.createReadStream(filePath).pipe(res);
    return true;
  }

  async getSignedDownloadUrl() {
    return null; // local driver never redirects — it streams directly
  }

  async delete(fileKey) {
    const filePath = path.join(UPLOAD_DIR, fileKey);
    await fsp.rm(filePath, { force: true });
  }
}

class S3StorageProvider {
  constructor() {
    // Lazily require so the AWS SDK is only needed when STORAGE_DRIVER=s3.
    this.bucket = config.storage.bucket;
  }

  async #client() {
    const { S3Client } = await import('@aws-sdk/client-s3');
    return new S3Client({
      endpoint: config.storage.endpoint,
      region: config.storage.region,
      credentials: {
        accessKeyId: config.storage.accessKeyId,
        secretAccessKey: config.storage.secretAccessKey,
      },
    });
  }

  async createUploadTarget(fileName, mimeType) {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
    const fileKey = `${uuid()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const client = await this.#client();
    const command = new PutObjectCommand({ Bucket: this.bucket, Key: fileKey, ContentType: mimeType });
    const uploadUrl = await getSignedUrl(client, command, { expiresIn: 300 });
    return { fileKey, uploadUrl, method: 'PUT' };
  }

  async streamToResponse(fileKey, res) {
    const url = await this.getSignedDownloadUrl(fileKey);
    if (!url) return false;
    res.redirect(302, url);
    return true;
  }

  async getSignedDownloadUrl(fileKey) {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
    const client = await this.#client();
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: fileKey });
    return getSignedUrl(client, command, { expiresIn: 300 });
  }

  async delete(fileKey) {
    const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await this.#client();
    await client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: fileKey }));
  }
}

export function getStorageProvider() {
  return config.storage.driver === 's3' ? new S3StorageProvider() : new LocalStorageProvider();
}
