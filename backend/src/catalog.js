import { Router } from 'express';
import { z } from 'zod';
import { db } from './db.js';
import { requireLogin, requireAdmin } from './auth.js';
import { HttpError, id, today, dateRange, paging } from './errors.js';
import { imageUpload, removeFile } from './upload.js';

export const catalog = Router();
const admin = [requireLogin, requireAdmin];
const propertyBody = z.object({ name: z.string().trim().min(2).max(100), area: z.string().trim().min(2).max(60) });
const roomBody = z.object({ room_type: z.enum(['Standard', 'Deluxe', 'Suite']), number: z.string().trim().min(1).max(10), base_rate_inr: z.coerce.number().positive().max(1000000) });

// ---- properties ----
catalog.get('/properties', async (req, res) => {
  const { q, area, page, limit } = paging.extend({ q: z.string().trim().max(60).optional(), area: z.string().trim().max(60).optional() }).parse(req.query);
  const { rows } = await db.query(
    `SELECT p.id, p.name, p.area,
       (SELECT min(base_rate_inr)::float FROM rooms WHERE property_id=p.id) AS from_price,
       (SELECT round(avg(rating),1)::float FROM reviews WHERE property_id=p.id) AS rating,
       (SELECT url FROM images WHERE property_id=p.id ORDER BY id LIMIT 1) AS image
     FROM properties p
     WHERE ($1::text IS NULL OR p.name ILIKE '%'||$1||'%' OR p.area ILIKE '%'||$1||'%')
       AND ($2::text IS NULL OR p.area = $2)
     ORDER BY p.name LIMIT $3 OFFSET $4`, [q ?? null, area ?? null, limit, (page - 1) * limit]);
  res.json({ page, items: rows });
});

catalog.get('/properties/:id', async (req, res) => {
  const pid = id.parse(req.params.id);
  const p = (await db.query('SELECT id,name,area FROM properties WHERE id=$1', [pid])).rows[0];
  if (!p) throw new HttpError(404, 'Hotel not found');
  const [images, reviews, types] = await Promise.all([
    db.query('SELECT id,url FROM images WHERE property_id=$1 ORDER BY id', [pid]),
    db.query('SELECT guest_name,rating,comment FROM reviews WHERE property_id=$1 ORDER BY id DESC LIMIT 10', [pid]),
    db.query(`SELECT t.name AS type, count(*)::int AS rooms, min(r.base_rate_inr)::float AS from_price
              FROM rooms r JOIN room_types t ON t.id=r.room_type_id WHERE r.property_id=$1 GROUP BY t.name ORDER BY 3`, [pid]),
  ]);
  res.json({ ...p, images: images.rows, reviews: reviews.rows, room_types: types.rows });
});

catalog.post('/properties', ...admin, async (req, res) => {
  const { name, area } = propertyBody.parse(req.body);
  res.status(201).json((await db.query('INSERT INTO properties (name,area) VALUES ($1,$2) RETURNING *', [name, area])).rows[0]);
});
catalog.put('/properties/:id', ...admin, async (req, res) => {
  const { name, area } = propertyBody.parse(req.body);
  const row = (await db.query('UPDATE properties SET name=$1, area=$2 WHERE id=$3 RETURNING *', [name, area, id.parse(req.params.id)])).rows[0];
  if (!row) throw new HttpError(404, 'Hotel not found');
  res.json(row);
});
catalog.delete('/properties/:id', ...admin, async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM properties WHERE id=$1', [id.parse(req.params.id)]);
  if (!rowCount) throw new HttpError(404, 'Hotel not found');
  res.status(204).end();
});

// ---- images ----
catalog.post('/properties/:id/images', ...admin, (req, res, next) => imageUpload(req, res, async (err) => {
  try {
    if (err) throw err.code === 'LIMIT_FILE_SIZE' ? new HttpError(400, 'Image must be under 2 MB') : err;
    if (!req.file) throw new HttpError(400, 'Choose an image');
    const url = `/uploads/${req.file.filename}`;
    try {
      const row = (await db.query('INSERT INTO images (property_id,url) VALUES ($1,$2) RETURNING *', [id.parse(req.params.id), url])).rows[0];
      res.status(201).json(row);
    } catch (e) { removeFile(url); throw e; }
  } catch (e) { next(e); }
}));
catalog.delete('/images/:id', ...admin, async (req, res) => {
  const row = (await db.query('DELETE FROM images WHERE id=$1 RETURNING url', [id.parse(req.params.id)])).rows[0];
  if (!row) throw new HttpError(404, 'Image not found');
  removeFile(row.url);
  res.status(204).end();
});

// ---- rooms ----
const roomSql = `SELECT r.id, r.property_id, r.number, t.name AS type, r.base_rate_inr::float AS base_rate_inr
                 FROM rooms r JOIN room_types t ON t.id=r.room_type_id`;
catalog.get('/properties/:id/rooms', async (req, res) => {
  res.json((await db.query(`${roomSql} WHERE r.property_id=$1 ORDER BY r.number`, [id.parse(req.params.id)])).rows);
});
const saveRoom = async (sql, params) => (await db.query(sql, params)).rows[0];
catalog.post('/properties/:id/rooms', ...admin, async (req, res) => {
  const b = roomBody.parse(req.body);
  const row = await saveRoom(`INSERT INTO rooms (property_id,room_type_id,number,base_rate_inr)
    VALUES ($1,(SELECT id FROM room_types WHERE name=$2),$3,$4) RETURNING id`, [id.parse(req.params.id), b.room_type, b.number, b.base_rate_inr]);
  res.status(201).json((await db.query(`${roomSql} WHERE r.id=$1`, [row.id])).rows[0]);
});
catalog.put('/rooms/:id', ...admin, async (req, res) => {
  const b = roomBody.parse(req.body), rid = id.parse(req.params.id);
  const row = await saveRoom(`UPDATE rooms SET room_type_id=(SELECT id FROM room_types WHERE name=$1), number=$2, base_rate_inr=$3
    WHERE id=$4 RETURNING id`, [b.room_type, b.number, b.base_rate_inr, rid]);
  if (!row) throw new HttpError(404, 'Room not found');
  res.json((await db.query(`${roomSql} WHERE r.id=$1`, [rid])).rows[0]);
});
catalog.delete('/rooms/:id', ...admin, async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM rooms WHERE id=$1', [id.parse(req.params.id)]);
  if (!rowCount) throw new HttpError(404, 'Room not found');
  res.status(204).end();
});

// ---- search: rooms that are free for the dates, with filters ----
catalog.get('/search', async (req, res) => {
  const q = dateRange.and(paging).and(z.object({
    area: z.string().trim().max(60).optional(), type: z.enum(['Standard', 'Deluxe', 'Suite']).optional(),
    max_price: z.coerce.number().positive().optional(), property_id: id.optional(),
  })).parse(req.query);
  if (q.check_in < today()) throw new HttpError(400, 'check_in cannot be in the past');
  const { rows } = await db.query(
    `SELECT r.id AS room_id, r.number, p.id AS property_id, p.name AS property, p.area, t.name AS type,
            r.base_rate_inr::float AS rate_per_night,
            ($2::date - $1::date) AS nights, (r.base_rate_inr * ($2::date - $1::date))::float AS total
     FROM rooms r JOIN properties p ON p.id=r.property_id JOIN room_types t ON t.id=r.room_type_id
     WHERE NOT EXISTS (SELECT 1 FROM bookings b WHERE b.room_id=r.id AND b.status <> 'cancelled'
                       AND daterange(b.check_in,b.check_out) && daterange($1::date,$2::date))
       AND ($3::text IS NULL OR p.area=$3) AND ($4::text IS NULL OR t.name=$4)
       AND ($5::numeric IS NULL OR r.base_rate_inr <= $5) AND ($6::int IS NULL OR p.id=$6)
     ORDER BY r.base_rate_inr, p.name, r.number LIMIT $7 OFFSET $8`,
    [q.check_in, q.check_out, q.area ?? null, q.type ?? null, q.max_price ?? null, q.property_id ?? null, q.limit, (q.page - 1) * q.limit]);
  res.json({ page: q.page, items: rows });
});
