import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';
import { db } from '../src/db.js';

const email = `test-${Date.now()}@example.com`;
const password = 'test-password-123';
let server, base;

before(() => new Promise((done) => {
  server = app.listen(0, () => { base = `http://localhost:${server.address().port}/api`; done(); });
}));
after(async () => {
  await db.query('DELETE FROM users WHERE email=$1', [email]);
  server.close();
  await db.end();
});

const call = (path, { body, token, cookie, method = 'POST' } = {}) => fetch(base + path, {
  method,
  headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...(cookie && { Cookie: cookie }) },
  body: body && JSON.stringify(body),
});

test('rejects bad input', async () => {
  assert.equal((await call('/auth/signup', { body: { name: 'A', email: 'x', password: '1' } })).status, 400);
});

test('sign up, login, roles, refresh and logout', async () => {
  const signup = await call('/auth/signup', { body: { name: 'Test User', email, password, role: 'admin' } });
  assert.equal(signup.status, 201);
  assert.equal((await signup.json()).user.role, 'user');
  assert.equal((await call('/auth/signup', { body: { name: 'Test User', email, password } })).status, 409);
  assert.equal((await call('/auth/login', { body: { email, password: 'wrong' } })).status, 401);

  const login = await call('/auth/login', { body: { email, password } });
  const { accessToken } = await login.json();
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('/me', { method: 'GET' })).status, 401);
  assert.equal((await call('/me', { method: 'GET', token: accessToken })).status, 200);
  assert.equal((await call('/admin/ping', { method: 'GET', token: accessToken })).status, 403);

  const refreshed = await call('/auth/refresh', { cookie });
  assert.equal(refreshed.status, 200);
  const next = refreshed.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('/auth/refresh', { cookie })).status, 401);
  assert.equal((await call('/auth/logout', { cookie: next })).status, 204);
  assert.equal((await call('/auth/refresh', { cookie: next })).status, 401);
});
