import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, call, adminToken, newUser } from './helpers.js';
import { db } from '../src/db.js';

let admin, a, b;
const dates = { check_in: '2027-06-10', check_out: '2027-06-13' };
before(async () => { await start(); admin = await adminToken(); a = await newUser('book-a'); b = await newUser('book-b'); });
after(async () => {
  try {
    const emails = [a.email, b.email];
    await db.query('DELETE FROM bookings WHERE user_id IN (SELECT id FROM users WHERE email = ANY($1))', [emails]);
    await db.query('DELETE FROM users WHERE email = ANY($1)', [emails]);
  } finally { await stop(); }
});

test('search shows free rooms, booking blocks double booking', async () => {
  assert.equal((await call('/search?check_in=2027-06-13&check_out=2027-06-10')).status, 400);
  assert.equal((await call('/search?check_in=2020-01-01&check_out=2020-01-03')).status, 400);
  const q = new URLSearchParams({ ...dates, type: 'Suite', max_price: '9000' });
  const found = await (await call(`/search?${q}`)).json();
  assert.ok(found.items.length > 0 && found.items.every((r) => r.type === 'Suite' && r.rate_per_night <= 9000));
  const room = found.items[0];
  assert.equal(room.total, room.rate_per_night * 3);

  assert.equal((await call('/bookings', { method: 'POST', body: { room_id: room.room_id, ...dates } })).status, 401);
  const first = await call('/bookings', { method: 'POST', token: a.token, body: { room_id: room.room_id, ...dates } });
  assert.equal(first.status, 201);
  const booking = await first.json();
  assert.equal(booking.nights, 3);
  const clash = await call('/bookings', { method: 'POST', token: b.token, body: { room_id: room.room_id, check_in: '2027-06-12', check_out: '2027-06-15' } });
  assert.equal(clash.status, 409);

  const after = await (await call(`/search?${q}&property_id=${room.property_id}`)).json();
  assert.ok(!after.items.some((r) => r.room_id === room.room_id));

  assert.equal((await (await call('/bookings', { token: b.token })).json()).items.length, 0);
  assert.equal((await (await call('/bookings', { token: a.token })).json()).items.length, 1);
  assert.equal((await call(`/bookings/${booking.id}`, { method: 'PATCH', token: b.token, body: { status: 'cancelled' } })).status, 404);
  assert.equal((await call(`/bookings/${booking.id}`, { method: 'PATCH', token: a.token, body: { status: 'checked_out' } })).status, 400);
  assert.equal((await call(`/bookings/${booking.id}`, { method: 'PATCH', token: a.token, body: { status: 'cancelled' } })).status, 200);
  assert.equal((await call('/bookings', { method: 'POST', token: b.token, body: { room_id: room.room_id, ...dates } })).status, 201);
  assert.equal((await call(`/bookings/${booking.id}`, { method: 'DELETE', token: a.token })).status, 403);
  assert.equal((await call(`/bookings/${booking.id}`, { method: 'DELETE', token: admin })).status, 204);
});

test('enquiries are public to send, admin only to read', async () => {
  const body = { name: 'Asha', email: 'asha@example.com', message: 'Do you allow pets?' };
  assert.equal((await call('/enquiries', { method: 'POST', body })).status, 201);
  assert.equal((await call('/enquiries', { method: 'POST', body: { ...body, email: 'bad' } })).status, 400);
  assert.equal((await call('/enquiries', { token: a.token })).status, 403);
  assert.ok((await (await call('/enquiries', { token: admin })).json()).length > 0);
  await db.query('DELETE FROM enquiries WHERE email=$1', [body.email]);
});

test('dashboard: occupancy, ADR and RevPAR', async () => {
  assert.equal((await call('/admin/dashboard?check_in=2026-10-01&check_out=2026-10-31', { token: a.token })).status, 403);
  const d = await (await call('/admin/dashboard?check_in=2026-10-01&check_out=2026-10-31', { token: admin })).json();
  assert.equal(d.properties.length, 14);
  const o = d.overall;
  assert.ok(o.occupancy_rate > 0 && o.occupancy_rate <= 1);
  assert.equal(o.nights_available, 126 * 30);
  assert.ok(Math.abs(o.revpar - o.adr * o.occupancy_rate) < 1);
  const one = await (await call(`/admin/dashboard?check_in=2026-10-01&check_out=2026-10-31&property_id=${d.properties[0].id}`, { token: admin })).json();
  assert.equal(one.properties.length, 1);
});
