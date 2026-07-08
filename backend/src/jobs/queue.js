import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config/index.js';

export const connection = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });

export const emailQueue = new Queue('email-delivery', { connection });
