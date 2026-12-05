import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Task } from '../src/models/Task.js';
import { clearRevokedTokens } from '../src/middleware/authMiddleware.js';

let mongoServer;
let httpServer;
let baseUrl;

test.before(async () => {
  process.env.JWT_SECRET = 'test_jwt_secret_for_cadence_verification_12345';
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.CLIENT_URL = 'http://localhost:5173';

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const app = createApp();
  await new Promise((resolve) => {
    httpServer = app.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

test.beforeEach(async () => {
  clearRevokedTokens();
  await Task.deleteMany({});
  await User.deleteMany({});
});

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('Auth: register, bcrypt salt >= 10, duplicate conflict, login, me, logout revocation', async () => {
  // 1. Register
  const regRes = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Siddharth Test',
      email: 'sid@example.com',
      password: 'Password123!',
    },
  });
  assert.equal(regRes.status, 201);
  assert.ok(regRes.data.token);
  assert.equal(regRes.data.user.email, 'sid@example.com');
  assert.equal(regRes.data.user.passwordHash, undefined);

  // Verify stored bcrypt hash uses >= 10 salt rounds
  const dbUser = await User.findOne({ email: 'sid@example.com' }).select('+passwordHash');
  assert.ok(dbUser.passwordHash.startsWith('$2'));
  const cost = Number(dbUser.passwordHash.split('$')[2]);
  assert.ok(cost >= 10, `Expected bcrypt cost >= 10, got ${cost}`);

  // 2. Duplicate registration returns 409
  const dupRes = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Duplicate',
      email: 'sid@example.com',
      password: 'Password123!',
    },
  });
  assert.equal(dupRes.status, 409);

  // 3. Wrong password returns 401
  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'sid@example.com', password: 'WrongPassword' },
  });
  assert.equal(badLogin.status, 401);

  // 4. Valid login succeeds
  const loginRes = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'sid@example.com', password: 'Password123!' },
  });
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.data.token);
  const token = loginRes.data.token;

  // 5. Protected /api/auth/me succeeds with token and fails without token
  const unauthMe = await api('/api/auth/me');
  assert.equal(unauthMe.status, 401);

  const authMe = await api('/api/auth/me', { token });
  assert.equal(authMe.status, 200);
  assert.equal(authMe.data.user.email, 'sid@example.com');

  // 6. Logout revokes the token immediately
  const logoutRes = await api('/api/auth/logout', { method: 'POST', token });
  assert.equal(logoutRes.status, 200);

  const afterLogoutMe = await api('/api/auth/me', { token });
  assert.equal(afterLogoutMe.status, 401);
});

test('Security: NoSQL operator injection in login payload is rejected cleanly', async () => {
  await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice', email: 'alice@example.com', password: 'Password123!' },
  });

  const injRes = await api('/api/auth/login', {
    method: 'POST',
    body: { email: { $ne: '' }, password: 'Password123!' },
  });
  assert.equal(injRes.status, 400);
});

test('Tasks CRUD, date filtering, schedule validation, bulk import, and ownership isolation', async () => {
  const userARes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'User A', email: 'usera@example.com', password: 'Password123!' },
  });
  const userBRes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'User B', email: 'userb@example.com', password: 'Password123!' },
  });

  const tokenA = userARes.data.token;
  const tokenB = userBRes.data.token;

  // Unauthenticated access blocked
  const unauthTasks = await api('/api/tasks?date=2026-12-06');
  assert.equal(unauthTasks.status, 401);

  // End <= Start rejected
  const invalidSchedule = await api('/api/tasks', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'Invalid Block',
      dateKey: '2026-12-06',
      scheduledStart: '2026-12-06T11:00:00.000Z',
      scheduledEnd: '2026-12-06T10:00:00.000Z',
      durationMinutes: 60,
    },
  });
  assert.equal(invalidSchedule.status, 400);

  // Create Task for User A on 2026-12-06
  const createRes = await api('/api/tasks', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'DBMS Revision',
      description: 'Relational algebra & normalization',
      category: 'Study',
      status: 'in_progress',
      dateKey: '2026-12-06',
      scheduledStart: '2026-12-06T10:00:00.000Z',
      scheduledEnd: '2026-12-06T11:30:00.000Z',
      durationMinutes: 90,
      actualTimeSpentSeconds: 1800,
      subtasks: [
        { id: 'sub_1', title: 'Normalization notes', isCompleted: true },
        { id: 'sub_2', title: 'Solve 10 PYQs', isCompleted: false },
      ],
    },
  });
  assert.equal(createRes.status, 201);
  const taskA = createRes.data.task;
  assert.ok(taskA.id);
  assert.equal(taskA.title, 'DBMS Revision');
  assert.equal(taskA.subtasks.length, 2);
  assert.equal(taskA.actualTimeSpentSeconds, 1800);

  // Create Task on another date to verify date filtering
  await api('/api/tasks', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'Next Day Task',
      dateKey: '2026-12-07',
      durationMinutes: 30,
    },
  });

  const listDec6 = await api('/api/tasks?date=2026-12-06', { token: tokenA });
  assert.equal(listDec6.status, 200);
  assert.equal(listDec6.data.tasks.length, 1);
  assert.equal(listDec6.data.tasks[0].id, taskA.id);

  // PATCH update sub-tasks, status, actualTimeSpentSeconds
  const patchRes = await api(`/api/tasks/${taskA.id}`, {
    method: 'PATCH',
    token: tokenA,
    body: {
      status: 'completed',
      actualTimeSpentSeconds: 2700,
      subtasks: [
        { id: 'sub_1', title: 'Normalization notes', isCompleted: true },
        { id: 'sub_2', title: 'Solve 10 PYQs', isCompleted: true },
      ],
    },
  });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.data.task.status, 'completed');
  assert.equal(patchRes.data.task.actualTimeSpentSeconds, 2700);
  assert.equal(patchRes.data.task.subtasks[1].isCompleted, true);

  // Bulk import
  const bulkRes = await api('/api/tasks/bulk', {
    method: 'POST',
    token: tokenA,
    body: {
      tasks: [
        { title: 'Imported 1', dateKey: '2026-12-06', durationMinutes: 25 },
        { title: 'Imported 2', dateKey: '2026-12-06', durationMinutes: 45 },
      ],
    },
  });
  assert.equal(bulkRes.status, 201);
  assert.equal(bulkRes.data.tasks.length, 2);

  // Ownership checks: User B cannot view, update, or delete User A's task
  const listB = await api('/api/tasks?date=2026-12-06', { token: tokenB });
  assert.equal(listB.status, 200);
  assert.equal(listB.data.tasks.length, 0);

  const patchForbidden = await api(`/api/tasks/${taskA.id}`, {
    method: 'PATCH',
    token: tokenB,
    body: { title: 'Hijacked' },
  });
  assert.equal(patchForbidden.status, 403);

  const deleteForbidden = await api(`/api/tasks/${taskA.id}`, {
    method: 'DELETE',
    token: tokenB,
  });
  assert.equal(deleteForbidden.status, 403);

  // User A can delete their own task
  const deleteOk = await api(`/api/tasks/${taskA.id}`, {
    method: 'DELETE',
    token: tokenA,
  });
  assert.equal(deleteOk.status, 200);

  const listAfterDelete = await api('/api/tasks?date=2026-12-06', { token: tokenA });
  assert.equal(listAfterDelete.data.tasks.some((t) => t.id === taskA.id), false);
});

test('Health check: supports GET and HEAD on /health and /api/health for UptimeRobot', async () => {
  for (const path of ['/health', '/api/health']) {
    const headRes = await fetch(`${baseUrl}${path}`, { method: 'HEAD' });
    assert.equal(headRes.status, 200);
    const headBody = await headRes.text();
    assert.equal(headBody, '');

    const getRes = await api(path);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.data.status, 'ok');
    assert.equal(typeof getRes.data.uptimeSeconds, 'number');
  }
});
