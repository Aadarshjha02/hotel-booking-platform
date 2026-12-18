import { app } from '../src/app.js';
import { db } from '../src/db.js';

export let base;
let server;
export const start = () => new Promise((done) => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; done(); }); });
export const stop = async () => { server.close(); await db.end(); };
export const call = (path, { body, token, method = 'GET' } = {}) => fetch(base + '/api' + path, {
  method,
  headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
  body: body && JSON.stringify(body),
});
export const login = async (email, password) => (await (await call('/auth/login', { method: 'POST', body: { email, password } })).json()).accessToken;
export const adminToken = () => login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
export const newUser = async (tag) => {
  const email = `${tag}-${Date.now()}@example.com`;
  const r = await call('/auth/signup', { method: 'POST', body: { name: 'Test Guest', email, password: 'test-password-123' } });
  return { email, token: (await r.json()).accessToken };
};
