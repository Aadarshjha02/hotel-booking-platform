import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db } from './db.js';
import { requireLogin, requireAdmin } from './auth.js';
import { HttpError, id, today, dateRange, paging } from './errors.js';

export const bookings = Router();
const sql = `SELECT b.id, b.user_id, b.guest_name, b.check_in::text, b.check_out::text, b.status, b.rate::float AS rate_per_night,
  (b.check_out - b.check_in) AS nights, (b.rate_inr * (b.check_out - b.check_in))::float AS total_inr,
  r.number AS room, p.id AS property_id, p.name AS property
  FROM bookings b JOIN rooms r ON r.id=b.room_id JOIN properties p ON p.id=r.property_id`;

bookings.post('/bookings', requireLogin, async (req, res) => {
  const b = dateRange.and(z.object({ room_id: id })).parse(req.body);
  if (b.check_in < today()) throw new HttpError(400, 'check_in cannot be in the past');
  const room = (await db.query('SELECT base_rate_inr FROM rooms WHERE id=$1', [b.room_id])).rows[0];
  if (!room) throw new HttpError(404, 'Room not found');
  const user = (await db.query('SELECT name FROM users WHERE id=$1', [req.user.sub])).rows[0];
  // the database refuses overlapping dates, so two guests cannot take the same room
  const row = (await db.query(
    `INSERT INTO bookings (room_id,user_id,guest_name,check_in,check_out,rate,currency,rate_inr,status)
     VALUES ($1,$2,$3,$4,$5,$6,'INR',$6,'confirmed') RETURNING id`,
    [b.room_id, req.user.sub, user.name, b.check_in, b.check_out, room.base_rate_inr])).rows[0];
  console.log(`booking created id=${row.id} user=${req.user.sub}`);
  res.status(201).json((await db.query(`${sql} WHERE b.id=$1`, [row.id])).rows[0]);
});

bookings.get('/bookings', requireLogin, async (req, res) => {
  const q = paging.extend({ property_id: id.optional(), status: z.enum(['confirmed', 'checked_out', 'cancelled']).optional() }).parse(req.query);
  const isAdmin = req.user.role === 'admin';
  const { rows } = await db.query(
    `${sql} WHERE ($1::boolean OR b.user_id=$2) AND ($3::int IS NULL OR p.id=$3) AND ($4::text IS NULL OR b.status=$4)
     ORDER BY b.check_in DESC, b.id DESC LIMIT $5 OFFSET $6`,
    [isAdmin, req.user.sub, q.property_id ?? null, q.status ?? null, q.limit, (q.page - 1) * q.limit]);
  res.json({ page: q.page, items: rows });
});

bookings.patch('/bookings/:id', requireLogin, async (req, res) => {
  const bid = id.parse(req.params.id), isAdmin = req.user.role === 'admin';
  const { status } = z.object({ status: z.enum(isAdmin ? ['confirmed', 'checked_out', 'cancelled'] : ['cancelled']) }).parse(req.body);
  const row = (await db.query('UPDATE bookings SET status=$1 WHERE id=$2 AND ($3::boolean OR user_id=$4) RETURNING id',
    [status, bid, isAdmin, req.user.sub])).rows[0];
  if (!row) throw new HttpError(404, 'Booking not found');
  res.json((await db.query(`${sql} WHERE b.id=$1`, [bid])).rows[0]);
});

bookings.delete('/bookings/:id', requireLogin, requireAdmin, async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM bookings WHERE id=$1', [id.parse(req.params.id)]);
  if (!rowCount) throw new HttpError(404, 'Booking not found');
  res.status(204).end();
});

// ---- enquiries from visitors ----
const enquiryLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, message: { error: 'Too many enquiries. Try later.' } });
bookings.post('/enquiries', enquiryLimit, async (req, res) => {
  const b = z.object({ property_id: id.optional(), name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().pipe(z.email()), message: z.string().trim().min(5).max(1000) }).parse(req.body);
  const row = (await db.query('INSERT INTO enquiries (property_id,name,email,message) VALUES ($1,$2,$3,$4) RETURNING id',
    [b.property_id ?? null, b.name, b.email, b.message])).rows[0];
  res.status(201).json(row);
});
bookings.get('/enquiries', requireLogin, requireAdmin, async (req, res) => {
  res.json((await db.query('SELECT * FROM enquiries ORDER BY id DESC LIMIT 100')).rows);
});
