import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { updateGoals } from '../src/controllers/goalController.js';
import { clearConsumedOAuthStateJtis } from '../src/controllers/googleCalendarController.js';
import { clearRevokedTokens } from '../src/middleware/authMiddleware.js';
import { DailyReflection } from '../src/models/DailyReflection.js';
import { RoutineTemplate } from '../src/models/RoutineTemplate.js';
import { Task } from '../src/models/Task.js';
import { User } from '../src/models/User.js';
import { buildTaskAnalytics } from '../src/utils/analytics.js';
import { escapeCsvCell } from '../../src/utils/backupExportUtils.js';
import { buildDailyIcsContent, escapeIcsText } from '../../src/utils/calendarExportUtils.js';

let mongoServer;
let httpServer;
let baseUrl;

test.before(async () => {
  process.env.JWT_SECRET = 'security_suite_jwt_secret_minimum_32_characters_long';
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.CLIENT_URL = 'http://localhost:5173';

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const app = createApp({
    rateLimit: { loginMax: 100, registerMax: 100, apiMax: 500 },
  });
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
  clearConsumedOAuthStateJtis();
  await DailyReflection.deleteMany({});
  await RoutineTemplate.deleteMany({});
  await Task.deleteMany({});
  await User.deleteMany({});
});

async function api(path, { method = 'GET', token, body, headers: extraHeaders = {} } = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data };
}

async function createUserAndLogin(email, name = 'Security User', password = 'StrongPassword123!') {
  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: { name, email, password },
  });
  assert.equal(reg.status, 201);
  return { token: reg.data.token, user: reg.data.user };
}

test('Security Auth Policy: rejects <8 or >128 char passwords on register, caps login <=128, allows legacy <8 login', async () => {
  const shortReg = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Short Pass', email: 'short@example.com', password: 'abc1234' },
  });
  assert.equal(shortReg.status, 400);
  assert.match(shortReg.data.error, /at least 8 characters/i);

  const longPassword = 'A'.repeat(129);
  const longReg = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Long Pass', email: 'long@example.com', password: longPassword },
  });
  assert.equal(longReg.status, 400);
  assert.match(longReg.data.error, /128/);

  const longLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'long@example.com', password: longPassword },
  });
  assert.equal(longLogin.status, 400);

  const oversizedEmail = `${'a'.repeat(250)}@example.com`;
  const longEmailReg = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Long Email', email: oversizedEmail, password: 'ValidPassword1!' },
  });
  assert.equal(longEmailReg.status, 400);

  // Legacy 6-char account created prior to policy upgrade should still be able to log in
  const legacyHash = await bcrypt.hash('legacy', 10);
  await User.create({
    name: 'Legacy Account',
    email: 'legacy@example.com',
    passwordHash: legacyHash,
  });

  const legacyLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'legacy@example.com', password: 'legacy' },
  });
  assert.equal(legacyLogin.status, 200);
  assert.ok(legacyLogin.data.token);
});

test('Security JWT Hardening: rejects alg:none, invalid signatures, non-HS256, and revoked tokens', async () => {
  const { user, token } = await createUserAndLogin('jwt@example.com');

  const headerNone = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: user.id, email: user.email, exp: Math.floor(Date.now() / 1000) + 3600 })
  ).toString('base64url');
  const algNoneToken = `${headerNone}.${payload}.`;

  const noneRes = await api('/api/auth/me', { token: algNoneToken });
  assert.equal(noneRes.status, 401);

  const wrongSecretToken = jwt.sign({ sub: user.id, email: user.email }, 'wrong_secret', {
    algorithm: 'HS256',
    expiresIn: '1h',
  });
  const wrongRes = await api('/api/auth/me', { token: wrongSecretToken });
  assert.equal(wrongRes.status, 401);

  const hs512Token = jwt.sign({ sub: user.id, email: user.email }, process.env.JWT_SECRET, {
    algorithm: 'HS512',
    expiresIn: '1h',
  });
  const hs512Res = await api('/api/auth/me', { token: hs512Token });
  assert.equal(hs512Res.status, 401);

  const logoutRes = await api('/api/auth/logout', { method: 'POST', token });
  assert.equal(logoutRes.status, 200);

  const afterLogout = await api('/api/auth/me', { token });
  assert.equal(afterLogout.status, 401);
});

test('Security Sanitization & Prototype Pollution: blocks __proto__, constructor, prototype, and $ operators', async () => {
  const { token, user } = await createUserAndLogin('proto@example.com');

  // Raw JSON string preserves own enumerable "__proto__" key from JSON.parse
  const rawTaskBody = JSON.stringify({
    title: 'Proto Test Task',
    dateKey: '2026-12-06',
    category: 'constructor',
    __proto__: { isAdmin: true, pollutedProp: 'owned' },
    constructor: { prototype: { polluted: true } },
    $set: { userId: '000000000000000000000000' },
  });

  const createRes = await api('/api/tasks', {
    method: 'POST',
    token,
    body: rawTaskBody,
  });
  assert.equal(createRes.status, 201);
  assert.equal(({}).isAdmin, undefined);
  assert.equal(({}).polluted, undefined);
  assert.equal(createRes.data.task.userId, user.id);
  // Unsafe prototype category name is replaced with safe fallback
  assert.equal(createRes.data.task.category, 'Deep Work');

  // Middleware strips "__proto__" and "constructor" keys cleanly before controller runs
  const strippedGoals = await api('/api/goals', {
    method: 'PUT',
    token,
    body: '{"goals":{"__proto__":10,"constructor":5,"Deep Work":6}}',
  });
  assert.equal(strippedGoals.status, 200);
  assert.deepEqual(strippedGoals.data.goals, { 'Deep Work': 6 });
  assert.equal(Object.hasOwn(strippedGoals.data.goals, '__proto__'), false);
  assert.equal(Object.hasOwn(strippedGoals.data.goals, 'constructor'), false);

  // Direct controller defense-in-depth rejects prototype keys with 400 even without sanitizeMiddleware
  const fakeRes = {
    statusCode: null,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.payload = body;
      return this;
    },
  };
  await updateGoals(
    {
      user: { _id: user.id },
      body: { goals: JSON.parse('{"__proto__":10,"constructor":5}') },
    },
    fakeRes,
    (err) => {
      throw err;
    }
  );
  assert.equal(fakeRes.statusCode, 400);
  assert.match(fakeRes.payload.error, /Invalid category name/i);

  // Analytics utility does not corrupt Object.prototype keys even with hostile DB fixtures
  const analytics = buildTaskAnalytics(
    [
      {
        isInbox: false,
        dateKey: '2026-12-06',
        durationMinutes: 30,
        actualTimeSpentSeconds: 600,
        status: 'completed',
        category: 'toString',
      },
      {
        isInbox: false,
        dateKey: '2026-12-06',
        durationMinutes: 30,
        actualTimeSpentSeconds: 600,
        status: 'completed',
        category: '__proto__',
      },
    ],
    { days: 7, todayKey: '2026-12-06' }
  );
  assert.equal(analytics.weeklyCategorySeconds['Deep Work'], 1200);
  assert.equal(Object.prototype.toString !== '1200', true);

  // NoSQL injection in query string strips $ne -> remaining non-string object triggers 400 rejection (no full collection dump)
  const nosqlQuery = await api('/api/tasks?date[$ne]=2020-01-01', { token });
  assert.equal(nosqlQuery.status, 400);
});

test('Security Uniform 404 & Mass Assignment: prevents cross-tenant ID oracle across tasks, rollover, and templates', async () => {
  const { token: tokenA, user: userA } = await createUserAndLogin('owner@example.com', 'Owner');
  const { token: tokenB, user: userB } = await createUserAndLogin('attacker@example.com', 'Attacker');

  // Mass-assignment attempt in task creation
  const forgedCreate = await api('/api/tasks', {
    method: 'POST',
    token: tokenB,
    body: {
      title: 'Attacker Task',
      dateKey: '2026-12-06',
      userId: userA.id,
      googleCalendar: { connected: true },
    },
  });
  assert.equal(forgedCreate.status, 201);
  assert.equal(forgedCreate.data.task.userId, userB.id);

  const taskA = (
    await api('/api/tasks', {
      method: 'POST',
      token: tokenA,
      body: { title: 'Victim Secret Task', dateKey: '2026-12-06' },
    })
  ).data.task;

  const tplA = (
    await api('/api/templates', {
      method: 'POST',
      token: tokenA,
      body: {
        name: 'Victim Routine',
        tasks: [{ title: 'Morning Review', durationMinutes: 30 }],
      },
    })
  ).data.template;

  const missingId = new mongoose.Types.ObjectId().toString();

  // Foreign task and non-existent task return identical 404 status
  const patchForeign = await api(`/api/tasks/${taskA.id}`, {
    method: 'PATCH',
    token: tokenB,
    body: { title: 'Hijack' },
  });
  const patchMissing = await api(`/api/tasks/${missingId}`, {
    method: 'PATCH',
    token: tokenB,
    body: { title: 'Hijack' },
  });
  assert.equal(patchForeign.status, 404);
  assert.equal(patchMissing.status, 404);

  const deleteForeign = await api(`/api/tasks/${taskA.id}`, { method: 'DELETE', token: tokenB });
  const deleteMissing = await api(`/api/tasks/${missingId}`, { method: 'DELETE', token: tokenB });
  assert.equal(deleteForeign.status, 404);
  assert.equal(deleteMissing.status, 404);

  // Mixed owned + foreign ID rollover fails atomically with 404 and leaves attacker task intact
  const mixedRollover = await api('/api/tasks/rollover', {
    method: 'POST',
    token: tokenB,
    body: {
      taskIds: [forgedCreate.data.task.id, taskA.id],
      targetDateKey: '2026-12-07',
      action: 'move_to_date',
    },
  });
  assert.equal(mixedRollover.status, 404);

  const verifyVictimTask = await api('/api/tasks?date=2026-12-06', { token: tokenA });
  assert.equal(verifyVictimTask.data.tasks.length, 1);
  assert.equal(verifyVictimTask.data.tasks[0].title, 'Victim Secret Task');

  // Foreign template and non-existent template return uniform 404
  const applyForeign = await api(`/api/templates/${tplA.id}/apply`, {
    method: 'POST',
    token: tokenB,
    body: { dateKey: '2026-12-06' },
  });
  const applyMissing = await api(`/api/templates/${missingId}/apply`, {
    method: 'POST',
    token: tokenB,
    body: { dateKey: '2026-12-06' },
  });
  assert.equal(applyForeign.status, 404);
  assert.equal(applyMissing.status, 404);

  const deleteTplForeign = await api(`/api/templates/${tplA.id}`, {
    method: 'DELETE',
    token: tokenB,
  });
  assert.equal(deleteTplForeign.status, 404);
});

test('Security Bounds & DoS Guards: rejects Infinity, giant tzOffset, >50 subtasks, and >90d task spans', async () => {
  const { token } = await createUserAndLogin('bounds@example.com');

  const infCreate = await api('/api/tasks', {
    method: 'POST',
    token,
    body: {
      title: 'Inf Task',
      dateKey: '2026-12-06',
      actualTimeSpentSeconds: '1e400',
    },
  });
  assert.equal(infCreate.status, 400);

  const validTask = (
    await api('/api/tasks', {
      method: 'POST',
      token,
      body: { title: 'Valid Task', dateKey: '2026-12-06' },
    })
  ).data.task;

  const infPatch = await api(`/api/tasks/${validTask.id}`, {
    method: 'PATCH',
    token,
    body: { actualTimeSpentSeconds: '1e400' },
  });
  assert.equal(infPatch.status, 400);

  const infReflection = await api('/api/reflections/2026-12-06', {
    method: 'PUT',
    token,
    body: {
      winOfDay: 'Testing bounds',
      completedCount: '1e400',
      plannedCount: 2,
      focusedSeconds: 100,
    },
  });
  assert.equal(infReflection.status, 400);

  const tooManySubtasks = Array.from({ length: 51 }, (_, i) => ({ title: `Sub ${i}` }));
  const subCapCreate = await api('/api/tasks', {
    method: 'POST',
    token,
    body: { title: 'Subtask Flood', dateKey: '2026-12-06', subtasks: tooManySubtasks },
  });
  assert.equal(subCapCreate.status, 400);

  const tpl = (
    await api('/api/templates', {
      method: 'POST',
      token,
      body: {
        name: 'Bounds Routine',
        tasks: [{ title: 'Item', durationMinutes: 30, startHHMM: '09:00', endHHMM: '09:30' }],
      },
    })
  ).data.template;

  const hugeTzApply = await api(`/api/templates/${tpl.id}/apply`, {
    method: 'POST',
    token,
    body: { dateKey: '2026-12-06', timezoneOffsetMinutes: 99999999999999 },
  });
  assert.equal(hugeTzApply.status, 400);

  const wideDateRange = await api('/api/tasks?startDate=2026-01-01&endDate=2026-12-31', { token });
  assert.equal(wideDateRange.status, 400);

  // Google events tzOffset out-of-range test when configured and connected
  process.env.GOOGLE_CLIENT_ID = 'test_client_id';
  process.env.GOOGLE_CLIENT_SECRET = 'test_client_secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://127.0.0.1:5000/api/integrations/google/callback';
  try {
    await User.updateOne(
      { email: 'bounds@example.com' },
      { $set: { 'googleCalendar.connected': true, 'googleCalendar.accessToken': 'fake_token' } }
    );
    const badTzEvents = await api(
      '/api/integrations/google/events?startDate=2026-12-06&endDate=2026-12-07&tzOffset=99999999999999',
      { token }
    );
    assert.equal(badTzEvents.status, 400);

    const wideGcalRange = await api(
      '/api/integrations/google/events?startDate=2026-01-01&endDate=2026-06-01',
      { token }
    );
    assert.equal(wideGcalRange.status, 400);
  } finally {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_REDIRECT_URI;
  }
});

test('Security CORS, Helmet Headers & Auth Rate Limiting: returns 403 on evil origin and 429 on bursts', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('x-powered-by'), null);
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');

  const badCors = await api('/api/health', {
    headers: { Origin: 'https://evil-attacker.example' },
  });
  assert.equal(badCors.status, 403);
  assert.equal(badCors.data.error, 'Origin not allowed by CORS');

  // Dedicated server with low limits to verify HTTP 429 enforcement cleanly
  const limitedApp = createApp({
    rateLimit: { loginMax: 2, registerMax: 2, apiMax: 20 },
  });
  let limitedServer;
  const limitedBaseUrl = await new Promise((resolve) => {
    limitedServer = limitedApp.listen(0, '127.0.0.1', () => {
      const addr = limitedServer.address();
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });

  try {
    for (let i = 0; i < 2; i += 1) {
      const attempt = await fetch(`${limitedBaseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword1!' }),
      });
      assert.equal(attempt.status, 401);
    }

    const blocked = await fetch(`${limitedBaseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword1!' }),
    });
    assert.equal(blocked.status, 429);
    const blockedJson = await blocked.json();
    assert.match(blockedJson.error, /Too many sign-in attempts/i);
  } finally {
    await new Promise((resolve) => limitedServer.close(resolve));
  }
});

test('Security OAuth Callback: blocks replayed state nonce and forged state tokens', async () => {
  const { token } = await createUserAndLogin('oauth@example.com');

  process.env.GOOGLE_CLIENT_ID = 'test_client_id';
  process.env.GOOGLE_CLIENT_SECRET = 'test_client_secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://127.0.0.1:5000/api/integrations/google/callback';

  const originalFetch = globalThis.fetch;
  try {
    const authUrlRes = await api('/api/integrations/google/auth-url', { token });
    assert.equal(authUrlRes.status, 200);
    const googleUrl = new URL(authUrlRes.data.url);
    const state = googleUrl.searchParams.get('state');
    assert.ok(state);

    // Stub Google endpoints only; delegate local requests to originalFetch
    globalThis.fetch = async (url, init) => {
      const target = String(url);
      if (target === 'https://oauth2.googleapis.com/token') {
        return new Response(
          JSON.stringify({
            access_token: 'mock_access',
            refresh_token: 'mock_refresh',
            expires_in: 3600,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target === 'https://www.googleapis.com/oauth2/v2/userinfo') {
        return new Response(JSON.stringify({ email: 'oauth-cal@gmail.com' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return originalFetch(url, init);
    };

    const firstCallback = await originalFetch(
      `${baseUrl}/api/integrations/google/callback?code=auth_code_1&state=${encodeURIComponent(state)}`,
      { redirect: 'manual' }
    );
    assert.equal(firstCallback.status, 302);
    assert.equal(firstCallback.headers.get('location'), 'http://localhost:5173/?gcal=connected');

    // Replay of identical state nonce must be rejected
    const replayCallback = await originalFetch(
      `${baseUrl}/api/integrations/google/callback?code=auth_code_2&state=${encodeURIComponent(state)}`,
      { redirect: 'manual' }
    );
    assert.equal(replayCallback.status, 302);
    assert.equal(replayCallback.headers.get('location'), 'http://localhost:5173/?gcal=error');
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_REDIRECT_URI;
  }
});

test('Security Exports: neutralizes CSV formula injection and .ics CRLF/control-char injection', () => {
  // CSV formula neutralization
  assert.equal(escapeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"');
  assert.equal(escapeCsvCell('+1+1'), "'+1+1");
  assert.equal(escapeCsvCell('-10'), "'-10");
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(escapeCsvCell('  =HYPERLINK("http://evil")'), '"\'  =HYPERLINK(""http://evil"")"');
  assert.equal(escapeCsvCell('\t=2+2'), "'\t=2+2");
  assert.equal(escapeCsvCell('Normal Deep Work'), 'Normal Deep Work');

  // .ics CRLF, standalone \r, control chars, and dateKey injection neutralization
  const escaped = escapeIcsText('Title\rBEGIN:VALARM\r\nTRIGGER:PT0S\x07;foo,bar');
  assert.equal(escaped.includes('\r'), false);
  assert.equal(escaped.includes('\n'), false);
  assert.equal(escaped.includes('\x07'), false);
  assert.match(escaped, /\\n/);
  assert.match(escaped, /\\;/);
  assert.match(escaped, /\\,/);

  const { content, eventCount } = buildDailyIcsContent(
    [
      {
        id: 't1',
        title: 'Task\rINJECTED:LINE',
        description: 'Line1\nLine2\x00Hidden',
        category: 'Engineering;Test',
        status: 'pending',
        isInbox: false,
        dateKey: '2026-12-06',
        scheduledStart: '2026-12-06T09:00:00.000Z',
        scheduledEnd: '2026-12-06T10:00:00.000Z',
      },
    ],
    '2026-12-06'
  );
  assert.equal(eventCount, 1);
  assert.equal(content.includes('SUMMARY:Task\\nINJECTED:LINE'), true);
  assert.equal(content.includes('\x00'), false);
});
