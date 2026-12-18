import { Router } from 'express';
import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db } from './db.js';

const DAYS_7 = 7 * 24 * 60 * 60 * 1000;
const hash = (token) => createHash('sha256').update(token).digest('hex');
const cookie = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/auth' });

const email = z.string().trim().toLowerCase().pipe(z.email());
const signupBody = z.object({ name: z.string().trim().min(2).max(80), email, password: z.string().min(8).max(72) });
const loginBody = z.object({ email, password: z.string().min(1).max(72) });

// short-lived access token + long-lived refresh token (only its hash is stored)
async function startSession(res, user, status = 200) {
  const refresh = randomBytes(48).toString('hex');
  await db.query('INSERT INTO refresh_tokens (user_id,token_hash,expires_at) VALUES ($1,$2,$3)',
    [user.id, hash(refresh), new Date(Date.now() + DAYS_7)]);
  res.cookie('refresh', refresh, { ...cookie(), maxAge: DAYS_7 });
  const accessToken = jwt.sign({ sub: String(user.id), role: user.role }, process.env.JWT_SECRET, { expiresIn: '15m' });
  res.status(status).json({ accessToken, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}

export const auth = Router();
const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, message: { error: 'Too many attempts. Try again later.' } });

auth.post('/signup', limit, async (req, res) => {
  const { name, email, password } = signupBody.parse(req.body);
  // role is never taken from the request, so nobody can sign up as admin
  const { rows } = await db.query(
    'INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING RETURNING *',
    [name, email, await bcrypt.hash(password, 10)]);
  if (!rows[0]) return res.status(409).json({ error: 'Email is already registered' });
  console.log(`signup user=${rows[0].id}`);
  await startSession(res, rows[0], 201);
});

auth.post('/login', limit, async (req, res) => {
  const { email, password } = loginBody.parse(req.body);
  const user = (await db.query('SELECT * FROM users WHERE lower(email)=$1', [email])).rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    console.log('login failed');
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  console.log(`login user=${user.id}`);
  await startSession(res, user);
});

// each refresh token works once: it is revoked and replaced
auth.post('/refresh', async (req, res) => {
  const token = req.cookies.refresh;
  const { rows } = token ? await db.query(
    `UPDATE refresh_tokens SET revoked_at=now()
     WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at > now() RETURNING user_id`, [hash(token)]) : { rows: [] };
  if (!rows[0]) return res.status(401).json({ error: 'Please log in again' });
  const user = (await db.query('SELECT * FROM users WHERE id=$1', [rows[0].user_id])).rows[0];
  await startSession(res, user);
});

auth.post('/logout', async (req, res) => {
  if (req.cookies.refresh)
    await db.query('UPDATE refresh_tokens SET revoked_at=now() WHERE token_hash=$1', [hash(req.cookies.refresh)]);
  res.clearCookie('refresh', cookie()).status(204).end();
});

export function requireLogin(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    req.user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch {
    res.status(401).json({ error: 'Please log in' });
  }
}
export const requireAdmin = (req, res, next) =>
  req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only' });
