import 'dotenv/config';

function required(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (v === undefined) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return v;
}

function parseList(value) {
  if (!value) return [];
  return value
    .split(/[,\n]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export const config = {
  port: Number(process.env.PORT || 3000),
  databaseUrl: required('DATABASE_URL', 'postgresql://postgres:password@localhost:5432/teamflow'),
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwtSecret: required('JWT_SECRET', 'dev-only-insecure-secret-change-me'),
  jwtExpiresIn: '7d',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  overloadThreshold: Number(process.env.OVERLOAD_THRESHOLD || 5),
  storage: {
    driver: process.env.STORAGE_DRIVER || 'local',
    endpoint: process.env.STORAGE_ENDPOINT,
    bucket: process.env.STORAGE_BUCKET,
    accessKeyId: process.env.STORAGE_ACCESS_KEY_ID,
    secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY,
    region: process.env.STORAGE_REGION || 'auto',
  },
  email: {
    resendApiKey: process.env.RESEND_API_KEY,
    smtpHost: process.env.SMTP_HOST,
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpUser: process.env.SMTP_USER,
    smtpPass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM || 'TeamFlow <notifications@teamflow.dev>',
    redirectTo: process.env.EMAIL_REDIRECT_TO,
    redirectDomains: parseList(process.env.EMAIL_REDIRECT_DOMAINS),
  },
  bcryptCostFactor: 12,
  uploadMaxBytes: 10 * 1024 * 1024, // 10MB — Engineering Spec §7
  allowedMimeTypes: [
    'image/png', 'image/jpeg', 'image/gif', 'image/webp',
    'application/pdf', 'text/plain', 'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip', 'application/json',
  ],
};
