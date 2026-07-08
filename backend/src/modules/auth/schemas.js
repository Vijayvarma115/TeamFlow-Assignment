import { z } from 'zod';

export const signupSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.string().email(),
  password: z.string().min(8).max(200),
  role: z.enum(['ADMIN', 'MEMBER']).optional(), // gap-fill: allow self-serve signup as either role for demo purposes; see DESIGN_DECISIONS.md
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
