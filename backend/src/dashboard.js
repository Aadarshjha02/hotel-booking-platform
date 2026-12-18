import { Router } from 'express';
import { z } from 'zod';
import { db } from './db.js';
import { requireLogin, requireAdmin } from './auth.js';
import { dateRange, id } from './errors.js';

export const dashboard = Router();
const round = (n, d = 2) => (Number.isFinite(n) ? Number(n.toFixed(d)) : 0);

// Occupancy = nights sold / nights available. ADR = revenue / nights sold. RevPAR = revenue / nights available.
// The period is check_in (included) to check_out (not included); only nights inside it are counted.
dashboard.get('/admin/dashboard', requireLogin, requireAdmin, async (req, res) => {
  const q = dateRange.and(z.object({ property_id: id.optional() })).parse(req.query);
  const days = (await db.query('SELECT ($2::date - $1::date) AS d', [q.check_in, q.check_out])).rows[0].d;
  const { rows } = await db.query(
    `SELECT p.id, p.name, count(DISTINCT r.id)::int AS rooms,
       COALESCE(sum(n.nights),0)::int AS nights_sold, COALESCE(sum(n.nights * n.rate_inr),0)::float AS revenue
     FROM properties p JOIN rooms r ON r.property_id=p.id
     LEFT JOIN LATERAL (
       SELECT GREATEST(0, LEAST(b.check_out,$2::date) - GREATEST(b.check_in,$1::date)) AS nights, b.rate_inr
       FROM bookings b WHERE b.room_id=r.id AND b.status <> 'cancelled'
         AND daterange(b.check_in,b.check_out) && daterange($1::date,$2::date)) n ON true
     WHERE $3::int IS NULL OR p.id=$3 GROUP BY p.id ORDER BY p.name`, [q.check_in, q.check_out, q.property_id ?? null]);
  const metrics = (rooms, sold, revenue) => {
    const available = rooms * days;
    return { nights_available: available, nights_sold: sold, revenue_inr: round(revenue),
      occupancy_rate: round(available ? sold / available : 0, 4), adr: round(sold ? revenue / sold : 0), revpar: round(available ? revenue / available : 0) };
  };
  const total = rows.reduce((a, r) => ({ rooms: a.rooms + r.rooms, sold: a.sold + r.nights_sold, revenue: a.revenue + r.revenue }), { rooms: 0, sold: 0, revenue: 0 });
  res.json({ period: { from: q.check_in, to: q.check_out, days },
    overall: metrics(total.rooms, total.sold, total.revenue),
    properties: rows.map((r) => ({ id: r.id, name: r.name, ...metrics(r.rooms, r.nights_sold, r.revenue) })) });
});
