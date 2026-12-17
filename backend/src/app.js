import express from 'express';
import cookieParser from 'cookie-parser';
import { z } from 'zod';
import { auth, requireLogin, requireAdmin } from './auth.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing. Run: npm run secret');

export const app = express();
app.use(express.json({ limit: '100kb' }), cookieParser());

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', auth);
app.get('/api/me', requireLogin, (req, res) => res.json({ id: Number(req.user.sub), role: req.user.role }));
app.get('/api/admin/ping', requireLogin, requireAdmin, (req, res) => res.json({ ok: true }));

// one place for all errors
app.use((err, req, res, next) => {
  if (err instanceof z.ZodError)
    return res.status(400).json({ error: 'Invalid input', fields: err.issues.map((i) => i.path.join('.')) });
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Bad request' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});
