import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../../common/prisma.js';
import { config } from '../../config/index.js';
import { ConflictError, UnauthorizedError } from '../../common/errors.js';

export async function signup({ name, email, password, role }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new ConflictError('An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, config.bcryptCostFactor);
  const user = await prisma.user.create({
    data: { name, email, passwordHash, role: role || 'MEMBER' },
  });
  return { user, token: issueToken(user) };
}

export async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new UnauthorizedError('Invalid email or password');
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw new UnauthorizedError('Invalid email or password');
  return { user, token: issueToken(user) };
}

export function issueToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

export function serializeUser(user) {
  const { passwordHash, ...rest } = user;
  return rest;
}
