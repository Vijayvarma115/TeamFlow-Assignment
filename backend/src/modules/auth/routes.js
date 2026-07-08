import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../../common/errorHandler.js';
import { signupSchema, loginSchema } from './schemas.js';
import * as authService from './service.js';

export const authRouter = Router();

// Engineering Spec §7 — 5 req/min/IP on /api/auth/*.
const authLimiter = rateLimit({ windowMs: 60_000, max: 5, standardHeaders: true, legacyHeaders: false });
authRouter.use(authLimiter);

authRouter.post('/signup', asyncHandler(async (req, res) => {
  const input = signupSchema.parse(req.body);
  const { user, token } = await authService.signup(input);
  res.status(201).json({ user: authService.serializeUser(user), token });
}));

authRouter.post('/login', asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const { user, token } = await authService.login(input);
  res.json({ user: authService.serializeUser(user), token });
}));
