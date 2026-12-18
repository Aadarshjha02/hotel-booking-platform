import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, stop, call, base, adminToken, newUser } from './helpers.js';
import { db } from '../src/db.js';

let admin, guest, hotelId;
before(async () => { await start(); admin = await adminToken(); guest = await newUser('catalog'); });
after(async () => {
  await db.query('DELETE FROM properties WHERE name LIKE $1', ['Test Hotel %']);
  await db.query('DELETE FROM users WHERE email=$1', [guest.email]);
  await stop();
});

test('public can list, search and view hotels', async () => {
  const list = await (await call('/properties?q=juhu')).json();
  assert.equal(list.items.length, 1);
  const one = await (await call(`/properties/${list.items[0].id}`)).json();
  assert.ok(one.room_types.length > 0);
  assert.equal((await call('/properties/999999')).status, 404);
});

test('only admins can change hotels; full create, update, delete', async () => {
  const name = `Test Hotel ${Date.now()}`;
  assert.equal((await call('/properties', { method: 'POST', body: { name, area: 'Colaba' } })).status, 401);
  assert.equal((await call('/properties', { method: 'POST', token: guest.token, body: { name, area: 'Colaba' } })).status, 403);
  assert.equal((await call('/properties', { method: 'POST', token: admin, body: { name: 'x', area: '' } })).status, 400);
  const created = await call('/properties', { method: 'POST', token: admin, body: { name, area: 'Colaba' } });
  assert.equal(created.status, 201);
  hotelId = (await created.json()).id;
  assert.equal((await call('/properties', { method: 'POST', token: admin, body: { name, area: 'Colaba' } })).status, 409);
  assert.equal((await call(`/properties/${hotelId}`, { method: 'PUT', token: admin, body: { name, area: 'Fort' } })).status, 200);

  const room = await call(`/properties/${hotelId}/rooms`, { method: 'POST', token: admin, body: { room_type: 'Deluxe', number: '501', base_rate_inr: 5000 } });
  assert.equal(room.status, 201);
  const roomId = (await room.json()).id;
  assert.equal((await call(`/rooms/${roomId}`, { method: 'PUT', token: admin, body: { room_type: 'Suite', number: '501', base_rate_inr: 8000 } })).status, 200);
  assert.equal((await call(`/properties/${hotelId}/rooms`, {})).status, 200);
  assert.equal((await call(`/rooms/${roomId}`, { method: 'DELETE', token: admin })).status, 204);
  assert.equal((await call(`/properties/${hotelId}`, { method: 'DELETE', token: admin })).status, 204);
  assert.equal((await call(`/properties/${hotelId}`)).status, 404);
});

test('image upload: admin only, type and size checked', async () => {
  const hotel = await (await call('/properties', { method: 'POST', token: admin, body: { name: `Test Hotel img ${Date.now()}`, area: 'Fort' } })).json();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const send = (token, file) => { const f = new FormData(); f.append('image', file.blob, file.name);
    return fetch(`${base}/api/properties/${hotel.id}/images`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: f }); };
  assert.equal((await send(guest.token, { blob: new Blob([png], { type: 'image/png' }), name: 'a.png' })).status, 403);
  assert.equal((await send(admin, { blob: new Blob(['hi'], { type: 'text/plain' }), name: 'a.txt' })).status, 400);
  assert.equal((await send(admin, { blob: new Blob([Buffer.alloc(3 * 1024 * 1024)], { type: 'image/png' }), name: 'big.png' })).status, 400);
  const ok = await send(admin, { blob: new Blob([png], { type: 'image/png' }), name: 'a.png' });
  assert.equal(ok.status, 201);
  const img = await ok.json();
  assert.equal((await fetch(base + img.url)).status, 200);
  assert.equal((await call(`/images/${img.id}`, { method: 'DELETE', token: admin })).status, 204);
});
