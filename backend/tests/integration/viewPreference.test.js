import { describe, it, expect, beforeEach, afterAll } from '@jest/globals';
import request from 'supertest';
import { prisma } from '../../src/common/prisma.js';
import { createApp } from '../../src/server.js';
import { resetDb } from './helpers.js';

const app = createApp();

describe('Project view preference (integration)', () => {
  beforeEach(resetDb);
  afterAll(async () => prisma.$disconnect());

  it('persists the selected view per user and project', async () => {
    const adminSignup = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Admin', email: 'admin-view@test.dev', password: 'password123', role: 'ADMIN' })
      .expect(201);

    const memberSignup = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Member', email: 'member-view@test.dev', password: 'password123' })
      .expect(201);

    const projectA = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminSignup.body.token}`)
      .send({ name: 'Preference Test A' })
      .expect(201);

    const projectB = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminSignup.body.token}`)
      .send({ name: 'Preference Test B' })
      .expect(201);

    await request(app)
      .post(`/api/projects/${projectA.body.id}/members`)
      .set('Authorization', `Bearer ${adminSignup.body.token}`)
      .send({ userId: memberSignup.body.user.id })
      .expect(201);

    await request(app)
      .post(`/api/projects/${projectB.body.id}/members`)
      .set('Authorization', `Bearer ${adminSignup.body.token}`)
      .send({ userId: memberSignup.body.user.id })
      .expect(201);

    const initial = await request(app)
      .get(`/api/users/me/projects/${projectA.body.id}/view-preference`)
      .set('Authorization', `Bearer ${memberSignup.body.token}`)
      .expect(200);
    expect(initial.body.viewMode).toBe('kanban');

    await request(app)
      .put(`/api/users/me/projects/${projectA.body.id}/view-preference`)
      .set('Authorization', `Bearer ${memberSignup.body.token}`)
      .send({ viewMode: 'calendar' })
      .expect(200);

    await request(app)
      .put(`/api/users/me/projects/${projectB.body.id}/view-preference`)
      .set('Authorization', `Bearer ${memberSignup.body.token}`)
      .send({ viewMode: 'list' })
      .expect(200);

    const memberProjectA = await request(app)
      .get(`/api/users/me/projects/${projectA.body.id}/view-preference`)
      .set('Authorization', `Bearer ${memberSignup.body.token}`)
      .expect(200);
    expect(memberProjectA.body.viewMode).toBe('calendar');

    const memberProjectB = await request(app)
      .get(`/api/users/me/projects/${projectB.body.id}/view-preference`)
      .set('Authorization', `Bearer ${memberSignup.body.token}`)
      .expect(200);
    expect(memberProjectB.body.viewMode).toBe('list');

    const adminProjectA = await request(app)
      .get(`/api/users/me/projects/${projectA.body.id}/view-preference`)
      .set('Authorization', `Bearer ${adminSignup.body.token}`)
      .expect(200);
    expect(adminProjectA.body.viewMode).toBe('kanban');
  });
});