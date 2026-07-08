import { z } from 'zod';

export const createProjectSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
});

export const updateProjectSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED']).optional(),
  defaultTheme: z.enum(['LIGHT', 'DARK']).nullable().optional(),
});

export const addMemberSchema = z.object({
  userId: z.string().uuid(),
  projectRole: z.enum(['OWNER', 'ADMIN', 'MEMBER']).optional(),
});
