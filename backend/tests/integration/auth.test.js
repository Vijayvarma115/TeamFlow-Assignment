import { describe, it, expect, beforeEach, afterAll } from '@jest/globals';
import request from 'supertest';
import { prisma } from '../../src/common/prisma.js';
import { createApp } from '../../src/server.js';
import { resetDb } from './helpers.js';

const app = createApp();

describe('Auth + RBAC (integration)', () => {
  beforeEach(resetDb);
  afterAll(async () => prisma.$disconnect());

  it('signs up, logs in, and rejects protected routes without a token', async () => {
    await request(app).post('/api/auth/signup').send({ name: 'Nora', email: 'nora@test.dev', password: 'password123' }).expect(201);
    const login = await request(app).post('/api/auth/login').send({ email: 'nora@test.dev', password: 'password123' }).expect(200);
    expect(login.body.token).toBeTruthy();

    await request(app).get('/api/users/me').expect(401);
    await request(app).get('/api/users/me').set('Authorization', 'Bearer garbage').expect(401);

    const me = await request(app).get('/api/users/me').set('Authorization', `Bearer ${login.body.token}`).expect(200);
    expect(me.body.email).toBe('nora@test.dev');
  });

  it('enforces the permissions matrix: a MEMBER cannot create a project', async () => {
    const signup = await request(app).post('/api/auth/signup').send({ name: 'Mel Member', email: 'mel@test.dev', password: 'password123' }).expect(201);
    await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${signup.body.token}`)
      .send({ name: 'Should be forbidden' })
      .expect(403);
  });

  it('allows an ADMIN to create a project', async () => {
    const signup = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Ada Admin', email: 'ada@test.dev', password: 'password123', role: 'ADMIN' })
      .expect(201);
    const created = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${signup.body.token}`)
      .send({ name: 'Allowed Project' })
      .expect(201);
    expect(created.body.name).toBe('Allowed Project');
  });
});
