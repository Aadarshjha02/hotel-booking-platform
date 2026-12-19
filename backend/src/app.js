import express from 'express';
import cookieParser from 'cookie-parser';
import { z } from 'zod';
import { auth, requireLogin, requireAdmin } from './auth.js';
import { catalog } from './catalog.js';
import { bookings } from './bookings.js';
import { dashboard } from './dashboard.js';
import { uploadDir } from './upload.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing. Run: npm run secret');

export const app = express();
// Render and Vercel sit in front of the server; without this, rate limits would see their address instead of the visitor's.
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }), cookieParser());
app.use('/uploads', express.static(uploadDir, { maxAge: '7d' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', auth);
app.get('/api/me', requireLogin, (req, res) => res.json({ id: Number(req.user.sub), role: req.user.role }));
app.get('/api/admin/ping', requireLogin, requireAdmin, (req, res) => res.json({ ok: true }));
app.use('/api', catalog, bookings, dashboard);

// one place for all errors
app.use((err, req, res, next) => {
  if (err instanceof z.ZodError)
    return res.status(400).json({ error: 'Invalid input', fields: err.issues.map((i) => i.path.join('.')) });
  const known = { '23505': 'Already exists', '23503': 'Still in use by other records', '23P01': 'Room is not available for those dates', '23502': 'Missing value' };
  if (known[err.code]) return res.status(err.code === '23502' ? 400 : 409).json({ error: known[err.code] });
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message || 'Bad request' });
  if (err.name === 'MulterError') return res.status(400).json({ error: 'Upload failed' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});
