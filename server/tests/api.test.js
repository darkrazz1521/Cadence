import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Task } from '../src/models/Task.js';
import { DailyReflection } from '../src/models/DailyReflection.js';
import { RoutineTemplate } from '../src/models/RoutineTemplate.js';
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
  await DailyReflection.deleteMany({});
  await RoutineTemplate.deleteMany({});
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

  // Bulk import preserves recurring master-child link without double-materialization
  const bulkRes = await api('/api/tasks/bulk', {
    method: 'POST',
    token: tokenA,
    body: {
      tasks: [
        { id: 'guest_master', title: 'Imported Daily', dateKey: '2026-12-08', durationMinutes: 25, recurrence: 'daily' },
        { id: 'guest_child', title: 'Imported Daily', dateKey: '2026-12-09', durationMinutes: 25, recurrence: 'daily', recurrenceSourceId: 'guest_master' },
      ],
    },
  });
  assert.equal(bulkRes.status, 201);
  assert.equal(bulkRes.data.tasks.length, 2);

  const dec9Tasks = await api('/api/tasks?date=2026-12-09', { token: tokenA });
  assert.equal(dec9Tasks.status, 200);
  assert.equal(dec9Tasks.data.tasks.length, 1);

  // Ownership checks: User B cannot view, update, or delete User A's task
  const listB = await api('/api/tasks?date=2026-12-06', { token: tokenB });
  assert.equal(listB.status, 200);
  assert.equal(listB.data.tasks.length, 0);

  const patchForbidden = await api(`/api/tasks/${taskA.id}`, {
    method: 'PATCH',
    token: tokenB,
    body: { title: 'Hijacked' },
  });
  assert.equal(patchForbidden.status, 404);

  const deleteForbidden = await api(`/api/tasks/${taskA.id}`, {
    method: 'DELETE',
    token: tokenB,
  });
  assert.equal(deleteForbidden.status, 404);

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

test('Phase 5: Brain Dump Inbox capture, isolation from daily tasks, and scheduling onto a date', async () => {
  const userRes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Inbox User', email: 'inbox@example.com', password: 'Password123!' },
  });
  const token = userRes.data.token;

  // Create unscheduled Inbox item
  const createInbox = await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Read System Design Chapter 4',
      category: 'Study',
      durationMinutes: 45,
      isInbox: true,
    },
  });
  assert.equal(createInbox.status, 201);
  assert.equal(createInbox.data.task.isInbox, true);
  assert.equal(createInbox.data.task.dateKey, null);
  assert.equal(createInbox.data.task.scheduledStart, null);

  const inboxId = createInbox.data.task.id;

  // Daily query must NOT include Inbox tasks
  const dailyList = await api('/api/tasks?date=2026-12-06', { token });
  assert.equal(dailyList.status, 200);
  assert.equal(dailyList.data.tasks.length, 0);

  // Inbox query returns the Inbox task
  const inboxList = await api('/api/tasks?inbox=true', { token });
  assert.equal(inboxList.status, 200);
  assert.equal(inboxList.data.tasks.length, 1);
  assert.equal(inboxList.data.tasks[0].id, inboxId);

  // Schedule Inbox task onto 2026-12-06 14:00 - 14:45
  const scheduledRes = await api(`/api/tasks/${inboxId}`, {
    method: 'PATCH',
    token,
    body: {
      isInbox: false,
      dateKey: '2026-12-06',
      scheduledStart: '2026-12-06T14:00:00.000Z',
      scheduledEnd: '2026-12-06T14:45:00.000Z',
      durationMinutes: 45,
    },
  });
  assert.equal(scheduledRes.status, 200);
  assert.equal(scheduledRes.data.task.isInbox, false);
  assert.equal(scheduledRes.data.task.dateKey, '2026-12-06');

  const inboxAfter = await api('/api/tasks?inbox=true', { token });
  assert.equal(inboxAfter.data.tasks.length, 0);

  const dailyAfter = await api('/api/tasks?date=2026-12-06', { token });
  assert.equal(dailyAfter.data.tasks.length, 1);
  assert.equal(dailyAfter.data.tasks[0].id, inboxId);
});

test('Phase 5: Recurring tasks (daily, weekdays, weekly) materialize idempotently without duplicates', async () => {
  const userRes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Recur User', email: 'recur@example.com', password: 'Password123!' },
  });
  const token = userRes.data.token;

  // 2026-12-04 is Friday; 2026-12-05 is Saturday; 2026-12-06 is Sunday; 2026-12-07 is Monday; 2026-12-12 is Saturday
  await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Daily Standup Prep',
      dateKey: '2026-12-05',
      scheduledStart: '2026-12-05T09:00:00.000Z',
      scheduledEnd: '2026-12-05T09:30:00.000Z',
      durationMinutes: 30,
      recurrence: 'daily',
      subtasks: [{ id: 's1', title: 'Check PRs', isCompleted: true }],
    },
  });

  await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Weekday LeetCode',
      dateKey: '2026-12-04',
      durationMinutes: 45,
      recurrence: 'weekdays',
    },
  });

  await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Weekly Review',
      dateKey: '2026-12-05',
      durationMinutes: 60,
      recurrence: 'weekly',
    },
  });

  // Sunday 2026-12-06 -> only Daily matches
  const sun1 = await api('/api/tasks?date=2026-12-06', { token });
  assert.equal(sun1.status, 200);
  assert.equal(sun1.data.tasks.length, 1);
  assert.equal(sun1.data.tasks[0].title, 'Daily Standup Prep');
  assert.equal(sun1.data.tasks[0].scheduledStart, '2026-12-06T09:00:00.000Z');
  assert.equal(sun1.data.tasks[0].subtasks[0].isCompleted, false);

  // Re-fetching Sunday 2026-12-06 must NOT create duplicates
  const sun2 = await api('/api/tasks?date=2026-12-06', { token });
  assert.equal(sun2.data.tasks.length, 1);

  // Monday 2026-12-07 -> Daily + Weekdays match
  const mon = await api('/api/tasks?date=2026-12-07', { token });
  assert.equal(mon.data.tasks.length, 2);
  const monTitles = mon.data.tasks.map((t) => t.title).sort();
  assert.deepEqual(monTitles, ['Daily Standup Prep', 'Weekday LeetCode']);

  // Next Saturday 2026-12-12 -> Daily + Weekly match
  const nextSat = await api('/api/tasks?date=2026-12-12', { token });
  assert.equal(nextSat.data.tasks.length, 2);
  const satTitles = nextSat.data.tasks.map((t) => t.title).sort();
  assert.deepEqual(satTitles, ['Daily Standup Prep', 'Weekly Review']);
});

test('Phase 5: Routine Templates CRUD, idempotent apply, and ownership enforcement', async () => {
  const userARes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Template A', email: 'tpla@example.com', password: 'Password123!' },
  });
  const userBRes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Template B', email: 'tplb@example.com', password: 'Password123!' },
  });
  const tokenA = userARes.data.token;
  const tokenB = userBRes.data.token;

  const createTpl = await api('/api/templates', {
    method: 'POST',
    token: tokenA,
    body: {
      name: 'Weekday Study Routine',
      description: 'Focused morning study blocks',
      tasks: [
        {
          templateItemId: 'item_os',
          title: 'OS Concepts',
          category: 'Study',
          durationMinutes: 60,
          startHHMM: '09:00',
          endHHMM: '10:00',
          subtasks: [{ title: 'Process scheduling' }, { title: 'Deadlocks' }],
        },
        {
          templateItemId: 'item_dsa',
          title: 'DSA Practice',
          category: 'Engineering',
          durationMinutes: 45,
          subtasks: [{ title: 'Solve 2 graph problems' }],
        },
      ],
    },
  });
  assert.equal(createTpl.status, 201);
  const tplId = createTpl.data.template.id;
  assert.equal(createTpl.data.template.tasks.length, 2);

  // List templates
  const listTpl = await api('/api/templates', { token: tokenA });
  assert.equal(listTpl.status, 200);
  assert.equal(listTpl.data.templates.length, 1);

  // Apply to 2026-12-08 with IST offset (-330 mins -> 09:00 IST = 03:30 UTC)
  const apply1 = await api(`/api/templates/${tplId}/apply`, {
    method: 'POST',
    token: tokenA,
    body: { dateKey: '2026-12-08', timezoneOffsetMinutes: -330 },
  });
  assert.equal(apply1.status, 200);
  assert.equal(apply1.data.appliedTasks.length, 2);
  assert.equal(apply1.data.skippedCount, 0);
  assert.equal(apply1.data.appliedTasks[0].scheduledStart, '2026-12-08T03:30:00.000Z');

  // Re-applying same template to 2026-12-08 skips both items (zero duplicates!)
  const apply2 = await api(`/api/templates/${tplId}/apply`, {
    method: 'POST',
    token: tokenA,
    body: { dateKey: '2026-12-08', timezoneOffsetMinutes: -330 },
  });
  assert.equal(apply2.status, 200);
  assert.equal(apply2.data.appliedTasks.length, 0);
  assert.equal(apply2.data.skippedCount, 2);

  // Confirm only 2 tasks exist on 2026-12-08
  const dayTasks = await api('/api/tasks?date=2026-12-08', { token: tokenA });
  assert.equal(dayTasks.data.tasks.length, 2);

  // User B ownership checks (uniform 404 to prevent ObjectId existence oracle)
  const applyForbidden = await api(`/api/templates/${tplId}/apply`, {
    method: 'POST',
    token: tokenB,
    body: { dateKey: '2026-12-08' },
  });
  assert.equal(applyForbidden.status, 404);

  const deleteForbidden = await api(`/api/templates/${tplId}`, {
    method: 'DELETE',
    token: tokenB,
  });
  assert.equal(deleteForbidden.status, 404);

  // User A deletes template
  const deleteOk = await api(`/api/templates/${tplId}`, {
    method: 'DELETE',
    token: tokenA,
  });
  assert.equal(deleteOk.status, 200);
});

test('Phase 6: Smart Rollover incompleteOnly query, move_to_date, send_to_inbox, and ownership checks', async () => {
  const userARes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Rollover A', email: 'rolla@example.com', password: 'Password123!' },
  });
  const userBRes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Rollover B', email: 'rollb@example.com', password: 'Password123!' },
  });
  const tokenA = userARes.data.token;
  const tokenB = userBRes.data.token;

  // Recurring rule from 2 days ago (must NOT materialize when incompleteOnly=true queries yesterday)
  await api('/api/tasks', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'Earlier Daily Habit',
      dateKey: '2026-12-03',
      durationMinutes: 20,
      recurrence: 'daily',
    },
  });

  // Yesterday's completed task (must be excluded by incompleteOnly=true)
  await api('/api/tasks', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'Yesterday Done',
      dateKey: '2026-12-04',
      status: 'completed',
      durationMinutes: 30,
    },
  });

  // Yesterday's two unfinished tasks
  const unf1 = await api('/api/tasks', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'Finish OS Assignment',
      dateKey: '2026-12-04',
      scheduledStart: '2026-12-04T16:00:00.000Z',
      scheduledEnd: '2026-12-04T17:00:00.000Z',
      durationMinutes: 60,
      status: 'in_progress',
      subtasks: [{ id: 's_1', title: 'Write tests', isCompleted: false }],
    },
  });
  const unf2 = await api('/api/tasks', {
    method: 'POST',
    token: tokenA,
    body: {
      title: 'Clean Up Repo Docs',
      dateKey: '2026-12-04',
      durationMinutes: 25,
      status: 'pending',
    },
  });

  const id1 = unf1.data.task.id;
  const id2 = unf2.data.task.id;

  // Query yesterday incompleteOnly=true
  const yestIncomplete = await api('/api/tasks?date=2026-12-04&incompleteOnly=true', {
    token: tokenA,
  });
  assert.equal(yestIncomplete.status, 200);
  assert.equal(yestIncomplete.data.tasks.length, 2);
  const titles = yestIncomplete.data.tasks.map((t) => t.title).sort();
  assert.deepEqual(titles, ['Clean Up Repo Docs', 'Finish OS Assignment']);

  // Move task 1 to Today (2026-12-05) -> clears old clock slot, keeps duration & subtasks
  const moveRes = await api('/api/tasks/rollover', {
    method: 'POST',
    token: tokenA,
    body: {
      taskIds: [id1],
      targetDateKey: '2026-12-05',
      action: 'move_to_date',
    },
  });
  assert.equal(moveRes.status, 200);
  assert.equal(moveRes.data.updatedTasks[0].dateKey, '2026-12-05');
  assert.equal(moveRes.data.updatedTasks[0].scheduledStart, null);
  assert.equal(moveRes.data.updatedTasks[0].durationMinutes, 60);
  assert.equal(moveRes.data.updatedTasks[0].subtasks.length, 1);

  // Send task 2 to Brain Dump Inbox
  const inboxRes = await api('/api/tasks/rollover', {
    method: 'POST',
    token: tokenA,
    body: {
      taskIds: [id2],
      action: 'send_to_inbox',
    },
  });
  assert.equal(inboxRes.status, 200);
  assert.equal(inboxRes.data.updatedTasks[0].isInbox, true);
  assert.equal(inboxRes.data.updatedTasks[0].dateKey, null);

  // Confirm yesterday incompleteOnly is now empty
  const yestAfter = await api('/api/tasks?date=2026-12-04&incompleteOnly=true', {
    token: tokenA,
  });
  assert.equal(yestAfter.data.tasks.length, 0);

  // Cross-user ownership check (uniform 404)
  const forbidden = await api('/api/tasks/rollover', {
    method: 'POST',
    token: tokenB,
    body: {
      taskIds: [id1],
      targetDateKey: '2026-12-05',
      action: 'move_to_date',
    },
  });
  assert.equal(forbidden.status, 404);
});

test('Phase 7 Analytics: heatmap, streaks, 7-day planned vs actual, estimation accuracy, and user isolation', async () => {
  const regA = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Analytics A', email: 'analytics-a@example.com', password: 'Password123!' },
  });
  const regB = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Analytics B', email: 'analytics-b@example.com', password: 'Password123!' },
  });
  const tokenA = regA.data.token;
  const tokenB = regB.data.token;

  // Create multi-day schedule ending Sunday 2026-12-06 (Monday of week = 2026-11-30)
  // Day 2026-12-03: active (45m planned, 45m focused = 2700s) -> streak gap test
  // Day 2026-12-04: active (60m planned, 75m focused = 4500s on Engineering -> +25%)
  // Day 2026-12-05: active (50m planned, 100m focused = 6000s on Engineering -> +100%)
  // Day 2026-12-06 (today): active (60m planned, 30m focused = 1800s on Study -> -50%)
  const fixtures = [
    {
      title: 'Old Streak Anchor',
      category: 'Deep Work',
      dateKey: '2026-12-01',
      durationMinutes: 30,
      actualTimeSpentSeconds: 1800,
      status: 'completed',
    },
    {
      title: 'Backend Refactor',
      category: 'Engineering',
      dateKey: '2026-12-04',
      durationMinutes: 60,
      actualTimeSpentSeconds: 4500,
      status: 'completed',
    },
    {
      title: 'API Integration',
      category: 'Engineering',
      dateKey: '2026-12-05',
      durationMinutes: 40,
      actualTimeSpentSeconds: 5700,
      status: 'completed',
    },
    {
      title: 'Algorithm Prep',
      category: 'Study',
      dateKey: '2026-12-06',
      durationMinutes: 60,
      actualTimeSpentSeconds: 1800,
      status: 'in_progress',
    },
    {
      title: 'Inbox Should Not Affect Heatmap',
      category: 'Study',
      isInbox: true,
      durationMinutes: 90,
      status: 'pending',
    },
  ];

  for (const item of fixtures) {
    const res = await api('/api/tasks', { method: 'POST', token: tokenA, body: item });
    assert.equal(res.status, 201);
  }

  // Noise task for User B (must not leak to User A analytics)
  await api('/api/tasks', {
    method: 'POST',
    token: tokenB,
    body: {
      title: 'User B Private Task',
      category: 'Study',
      dateKey: '2026-12-06',
      durationMinutes: 120,
      actualTimeSpentSeconds: 7200,
      status: 'completed',
    },
  });

  const analyticsRes = await api('/api/tasks/analytics?days=90&today=2026-12-06', {
    token: tokenA,
  });
  assert.equal(analyticsRes.status, 200);
  const { range, streaks, heatmap, last7Days, weeklyCategorySeconds, estimationAccuracy } =
    analyticsRes.data;

  assert.equal(range.days, 90);
  assert.equal(range.endDateKey, '2026-12-06');
  assert.equal(range.weekStartKey, '2026-11-30');
  assert.equal(heatmap.length, 90);
  assert.equal(last7Days.length, 7);
  assert.equal(streaks.currentStreak, 3); // 12-04, 12-05, 12-06
  assert.equal(streaks.longestStreak, 3);
  assert.equal(streaks.activeDays, 4);

  // Weekly totals should include all 4 active non-inbox tasks inside Mon 2026-11-30 .. Sun 2026-12-06
  assert.equal(weeklyCategorySeconds.Engineering, 10200); // 4500 + 5700
  assert.equal(weeklyCategorySeconds.Study, 1800); // User B's 7200s must not leak
  assert.equal(weeklyCategorySeconds['Deep Work'], 1800);

  const engAcc = estimationAccuracy.find((c) => c.category === 'Engineering');
  const studyAcc = estimationAccuracy.find((c) => c.category === 'Study');
  assert.ok(engAcc);
  assert.equal(engAcc.totalPlannedMinutes, 100);
  assert.equal(engAcc.totalActualMinutes, 170);
  assert.equal(engAcc.variancePercent, 70);
  assert.ok(engAcc.insightText.includes('+70% longer than planned on Engineering'));
  assert.ok(studyAcc);
  assert.equal(studyAcc.variancePercent, -50);

  // Validation checks
  const badToday = await api('/api/tasks/analytics?today=not-a-date', { token: tokenA });
  assert.equal(badToday.status, 400);
  const badDays = await api('/api/tasks/analytics?days=2', { token: tokenA });
  assert.equal(badDays.status, 400);
});

test('Phase 7 Weekly Goals: GET & PUT /api/goals persistence, clearing zero targets, and validation', async () => {
  const regRes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Goals User', email: 'goals@example.com', password: 'Password123!' },
  });
  const token = regRes.data.token;

  // Defaults empty
  const initRes = await api('/api/goals', { token });
  assert.equal(initRes.status, 200);
  assert.deepEqual(initRes.data.goals, {});

  // Update goals
  const putRes = await api('/api/goals', {
    method: 'PUT',
    token,
    body: {
      goals: {
        Study: 15,
        Engineering: 10.5,
        Personal: 0, // zero clears/omits optional target
      },
    },
  });
  assert.equal(putRes.status, 200);
  assert.deepEqual(putRes.data.goals, { Study: 15, Engineering: 10.5 });

  // Fetch again to confirm DB persistence
  const fetchRes = await api('/api/goals', { token });
  assert.equal(fetchRes.status, 200);
  assert.deepEqual(fetchRes.data.goals, { Study: 15, Engineering: 10.5 });

  // Validation error on negative or >168 hours
  const invalidRes = await api('/api/goals', {
    method: 'PUT',
    token,
    body: { goals: { Study: -5 } },
  });
  assert.equal(invalidRes.status, 400);

  const overMaxRes = await api('/api/goals', {
    method: 'PUT',
    token,
    body: { goals: { Study: 200 } },
  });
  assert.equal(overMaxRes.status, 400);
});

test('Phase 8 Tasks: priority/energy fields, validation, recurrence preservation & week range queries', async () => {
  const regRes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Priority User', email: 'priority@example.com', password: 'Password123!' },
  });
  const token = regRes.data.token;

  // Create recurring master with p1 + light
  const createRes = await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Inbox Triage',
      dateKey: '2026-12-07',
      durationMinutes: 30,
      priority: 'p1',
      energy: 'light',
      recurrence: 'daily',
    },
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.data.task.priority, 'p1');
  assert.equal(createRes.data.task.energy, 'light');

  // Defaults apply when omitted
  const defaultRes = await api('/api/tasks', {
    method: 'POST',
    token,
    body: { title: 'Default Block', dateKey: '2026-12-08', durationMinutes: 45 },
  });
  assert.equal(defaultRes.status, 201);
  assert.equal(defaultRes.data.task.priority, 'p2');
  assert.equal(defaultRes.data.task.energy, 'deep');

  // Invalid priority/energy return 400
  const badPriority = await api('/api/tasks', {
    method: 'POST',
    token,
    body: { title: 'Invalid', dateKey: '2026-12-08', priority: 'p0' },
  });
  assert.equal(badPriority.status, 400);

  const validPatchBad = await api(`/api/tasks/${defaultRes.data.task.id}`, {
    method: 'PATCH',
    token,
    body: { energy: 'ultra' },
  });
  assert.equal(validPatchBad.status, 400);

  // Patch priority & energy cleanly
  const patchOk = await api(`/api/tasks/${defaultRes.data.task.id}`, {
    method: 'PATCH',
    token,
    body: { priority: 'p3', energy: 'light' },
  });
  assert.equal(patchOk.status, 200);
  assert.equal(patchOk.data.task.priority, 'p3');
  assert.equal(patchOk.data.task.energy, 'light');

  // Week range query materializes daily recurrence across dates
  const rangeRes = await api('/api/tasks?startDate=2026-12-07&endDate=2026-12-09', { token });
  assert.equal(rangeRes.status, 200);
  const triageCopies = rangeRes.data.tasks.filter((t) => t.title === 'Inbox Triage');
  assert.equal(triageCopies.length, 3);
  assert.ok(triageCopies.every((t) => t.priority === 'p1' && t.energy === 'light'));

  // includeAll=true includes both inbox and daily tasks
  await api('/api/tasks', {
    method: 'POST',
    token,
    body: { title: 'Unscheduled Idea', isInbox: true, priority: 'p1', energy: 'deep' },
  });
  const allRes = await api('/api/tasks?includeAll=true', { token });
  assert.equal(allRes.status, 200);
  assert.ok(allRes.data.tasks.some((t) => t.isInbox && t.title === 'Unscheduled Idea'));
});

test('Phase 8 Reflections: GET & PUT /api/reflections persistence, updates & isolation', async () => {
  const regA = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Reflect A', email: 'reflect-a@example.com', password: 'Password123!' },
  });
  const regB = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Reflect B', email: 'reflect-b@example.com', password: 'Password123!' },
  });

  // Initial missing reflection returns null
  const initRes = await api('/api/reflections?date=2026-12-06', { token: regA.data.token });
  assert.equal(initRes.status, 200);
  assert.equal(initRes.data.reflection, null);

  // Upsert reflection
  const putRes = await api('/api/reflections/2026-12-06', {
    method: 'PUT',
    token: regA.data.token,
    body: {
      winOfDay: 'Shipped full timeline drag and offline queue cleanly!',
      completedCount: 5,
      plannedCount: 6,
      focusedSeconds: 10800,
    },
  });
  assert.equal(putRes.status, 200);
  assert.equal(
    putRes.data.reflection.winOfDay,
    'Shipped full timeline drag and offline queue cleanly!'
  );
  assert.equal(putRes.data.reflection.focusedSeconds, 10800);

  // User B remains isolated
  const bRes = await api('/api/reflections?date=2026-12-06', { token: regB.data.token });
  assert.equal(bRes.status, 200);
  assert.equal(bRes.data.reflection, null);

  // Bad date validation
  const badRes = await api('/api/reflections/invalid-date', {
    method: 'PUT',
    token: regA.data.token,
    body: { winOfDay: 'Nope' },
  });
  assert.equal(badRes.status, 400);
});

test('Phase 8 Google Calendar: graceful unconfigured handling + mocked OAuth connected events & disconnect', async () => {
  const regRes = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'GCal Tester', email: 'gcal@example.com', password: 'Password123!' },
  });
  const token = regRes.data.token;
  const userId = regRes.data.user.id;

  // Ensure unconfigured env state works cleanly without errors
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_REDIRECT_URI;

  const statusUnconf = await api('/api/integrations/google/status', { token });
  assert.equal(statusUnconf.status, 200);
  assert.equal(statusUnconf.data.configured, false);
  assert.equal(statusUnconf.data.connected, false);

  const authUnconf = await api('/api/integrations/google/auth-url', { token });
  assert.equal(authUnconf.status, 503);
  assert.equal(authUnconf.data.configured, false);

  const eventsUnconf = await api('/api/integrations/google/events?date=2026-12-06', { token });
  assert.equal(eventsUnconf.status, 200);
  assert.equal(eventsUnconf.data.configured, false);
  assert.deepEqual(eventsUnconf.data.events, []);

  // Simulate configured env vars & connected tokens, stubbing only Google API fetch calls
  const origFetch = globalThis.fetch;
  process.env.GOOGLE_CLIENT_ID = 'mock-client-id';
  process.env.GOOGLE_CLIENT_SECRET = 'mock-client-secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/integrations/google/callback';

  await User.findByIdAndUpdate(userId, {
    googleCalendar: {
      connected: true,
      email: 'gcal@gmail.com',
      accessToken: 'mock-access-token',
      refreshToken: 'mock-refresh-token',
      expiryDate: new Date(Date.now() + 3600 * 1000),
    },
  });

  globalThis.fetch = async (url, options) => {
    const urlStr = String(url);
    if (urlStr.startsWith('https://www.googleapis.com/calendar/v3/calendars/primary/events')) {
      return new Response(
        JSON.stringify({
          items: [
            {
              id: 'evt_1',
              summary: 'Architecture Sync',
              status: 'confirmed',
              transparency: 'opaque',
              start: { dateTime: '2026-12-06T10:00:00.000Z' },
              end: { dateTime: '2026-12-06T11:00:00.000Z' },
            },
            {
              id: 'evt_free',
              summary: 'Optional Reminder',
              transparency: 'transparent',
              start: { dateTime: '2026-12-06T12:00:00.000Z' },
              end: { dateTime: '2026-12-06T12:30:00.000Z' },
            },
            {
              id: 'evt_allday',
              summary: 'All Day Holiday',
              start: { date: '2026-12-06' },
              end: { date: '2026-12-07' },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return origFetch(url, options);
  };

  try {
    const statusConn = await api('/api/integrations/google/status', { token });
    assert.equal(statusConn.status, 200);
    assert.equal(statusConn.data.configured, true);
    assert.equal(statusConn.data.connected, true);
    assert.equal(statusConn.data.email, 'gcal@gmail.com');

    const authConn = await api('/api/integrations/google/auth-url', { token });
    assert.equal(authConn.status, 200);
    assert.ok(authConn.data.url.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'));

    const eventsConn = await api('/api/integrations/google/events?date=2026-12-06', { token });
    assert.equal(eventsConn.status, 200);
    assert.equal(eventsConn.data.connected, true);
    assert.equal(eventsConn.data.events.length, 1);
    assert.equal(eventsConn.data.events[0].isBusyBlock, true);
    assert.equal(eventsConn.data.events[0].summary, 'Busy · Architecture Sync');

    const discRes = await api('/api/integrations/google/disconnect', { method: 'POST', token });
    assert.equal(discRes.status, 200);
    assert.equal(discRes.data.connected, false);
  } finally {
    globalThis.fetch = origFetch;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_REDIRECT_URI;
  }
});

test('Flow Stopwatch Mode: creation, zero duration rules, updates, bulk import & honest analytics exclusion', async () => {
  const regRes = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Flow User',
      email: 'flow@example.com',
      password: 'Password123!',
    },
  });
  assert.equal(regRes.status, 201);
  const token = regRes.data.token;

  // 1. Create open-ended stopwatch task with durationMinutes: 0
  const flowRes = await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Open Research Session',
      category: 'Deep Work',
      dateKey: '2026-12-08',
      timerMode: 'stopwatch',
      durationMinutes: 0,
    },
  });
  assert.equal(flowRes.status, 201);
  assert.equal(flowRes.data.task.timerMode, 'stopwatch');
  assert.equal(flowRes.data.task.durationMinutes, 0);
  assert.equal(flowRes.data.task.scheduledStart, null);
  assert.equal(flowRes.data.task.scheduledEnd, null);

  // 2. Countdown task with durationMinutes: 0 is rejected (400)
  const badCountdown = await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Zero Countdown Task',
      category: 'Deep Work',
      dateKey: '2026-12-08',
      timerMode: 'countdown',
      durationMinutes: 0,
    },
  });
  assert.equal(badCountdown.status, 400);

  // Invalid timerMode rejected (400)
  const badMode = await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Bad Mode Task',
      dateKey: '2026-12-08',
      timerMode: 'infinite',
    },
  });
  assert.equal(badMode.status, 400);

  // 3. Create Inbox stopwatch task
  const inboxFlow = await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Inbox Exploratory Spike',
      isInbox: true,
      timerMode: 'stopwatch',
      durationMinutes: 0,
    },
  });
  assert.equal(inboxFlow.status, 201);
  assert.equal(inboxFlow.data.task.isInbox, true);
  assert.equal(inboxFlow.data.task.timerMode, 'stopwatch');
  assert.equal(inboxFlow.data.task.durationMinutes, 0);

  // 4. Finish & log stopwatch window + actualTimeSpentSeconds via PATCH
  const patchFlow = await api(`/api/tasks/${flowRes.data.task.id}`, {
    method: 'PATCH',
    token,
    body: {
      status: 'completed',
      actualTimeSpentSeconds: 1800,
      scheduledStart: '2026-12-08T10:00:00.000Z',
      scheduledEnd: '2026-12-08T10:30:00.000Z',
    },
  });
  assert.equal(patchFlow.status, 200);
  assert.equal(patchFlow.data.task.timerMode, 'stopwatch');
  assert.equal(patchFlow.data.task.durationMinutes, 0);
  assert.equal(patchFlow.data.task.actualTimeSpentSeconds, 1800);
  assert.equal(patchFlow.data.task.scheduledStart, '2026-12-08T10:00:00.000Z');
  assert.equal(patchFlow.data.task.scheduledEnd, '2026-12-08T10:30:00.000Z');

  // 5. Converting stopwatch task -> countdown without duration defaults cleanly to 30m
  const convertRes = await api(`/api/tasks/${inboxFlow.data.task.id}`, {
    method: 'PATCH',
    token,
    body: {
      isInbox: false,
      dateKey: '2026-12-08',
      timerMode: 'countdown',
    },
  });
  assert.equal(convertRes.status, 200);
  assert.equal(convertRes.data.task.timerMode, 'countdown');
  assert.equal(convertRes.data.task.durationMinutes, 30);

  // 6. Bulk import mix of countdown & stopwatch
  const bulkRes = await api('/api/tasks/bulk', {
    method: 'POST',
    token,
    body: {
      tasks: [
        {
          id: 'bulk-countdown-eng',
          title: 'Planned Sprint Coding',
          category: 'Engineering',
          dateKey: '2026-12-08',
          durationMinutes: 60,
          actualTimeSpentSeconds: 3600,
          status: 'completed',
          timerMode: 'countdown',
        },
        {
          id: 'bulk-flow-eng',
          title: 'Unplanned Bug Exploration',
          category: 'Engineering',
          dateKey: '2026-12-08',
          durationMinutes: 0,
          actualTimeSpentSeconds: 1800,
          status: 'completed',
          timerMode: 'stopwatch',
        },
      ],
    },
  });
  assert.equal(bulkRes.status, 201);
  assert.equal(bulkRes.data.tasks.length, 2);

  // 7. Analytics: stopwatch focused time counts in heatmap + weeklyCategorySeconds,
  //    but stays excluded from plannedMinutes and estimationAccuracy variance calculations
  const analyticsRes = await api('/api/tasks/analytics?today=2026-12-08&days=90', { token });
  assert.equal(analyticsRes.status, 200);
  const { heatmap, last7Days, streaks, weeklyCategorySeconds, estimationAccuracy } =
    analyticsRes.data;

  const dayEntry = heatmap.find((d) => d.dateKey === '2026-12-08');
  assert.ok(dayEntry);
  assert.equal(dayEntry.focusedSeconds, 7200); // 1800 (Deep Work flow) + 3600 (Eng) + 1800 (Eng flow)
  assert.equal(dayEntry.plannedMinutes, 90); // 60m Eng countdown + 30m converted countdown (0m from stopwatch)
  assert.equal(streaks.currentStreak, 1);
  assert.equal(streaks.totalFocusedSeconds, 7200);

  const todayBar = last7Days.find((d) => d.dateKey === '2026-12-08');
  assert.ok(todayBar);
  assert.equal(todayBar.plannedMinutes, 90);
  assert.equal(todayBar.actualMinutes, 120);

  assert.equal(weeklyCategorySeconds['Deep Work'], 1800);
  assert.equal(weeklyCategorySeconds.Engineering, 5400);

  // Deep Work had ONLY a stopwatch task, so it must NOT appear in estimationAccuracy
  const deepWorkAcc = estimationAccuracy.find((c) => c.category === 'Deep Work');
  assert.equal(deepWorkAcc, undefined);

  // Engineering had 60m planned countdown + 60m actual + 30m stopwatch (excluded from variance)
  const engAcc = estimationAccuracy.find((c) => c.category === 'Engineering');
  assert.ok(engAcc);
  assert.equal(engAcc.totalPlannedMinutes, 60);
  assert.equal(engAcc.totalActualMinutes, 60);
  assert.equal(engAcc.variancePercent, 0);
});
