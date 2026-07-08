import { z } from 'zod';

export const createRcaSchema = z.object({
  title: z.string().min(1).max(300),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  taskId: z.string().uuid().nullable().optional(),
});

export const updateSectionSchema = z.object({
  content: z.string().max(20_000),
});

export const submitRcaSchema = z.object({
  reviewerIds: z.array(z.string().uuid()).min(1),
});

export const reviewDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  comment: z.string().min(1, 'A comment is required, especially for a rejection').max(5000),
});

export const reassignReviewerSchema = z.object({
  newUserId: z.string().uuid(),
});

export const cancelRcaSchema = z.object({
  reason: z.string().min(1).max(2000),
});
