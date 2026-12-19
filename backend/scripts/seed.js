import 'dotenv/config';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const { DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
const USD_TO_INR = Number(process.env.USD_TO_INR || 85);
if (!DATABASE_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set the values in .env first');

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const json = (f) => JSON.parse(read(`../data/${f}.json`));
const standard = { 'standard': 'Standard', 'classic room': 'Standard', 'std': 'Standard',
  'deluxe': 'Deluxe', 'superior': 'Deluxe', 'dlx': 'Deluxe',
  'suite': 'Suite', 'executive suite': 'Suite', 'royal suite': 'Suite' };

const baseRate = { Standard: 3500, Deluxe: 5200, Suite: 9000 };
const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
const one = async (sql, values) => (await db.query(sql, values)).rows[0];

try {
  await db.query('BEGIN');
  await db.query(read('../db/schema.sql'));
  await db.query("INSERT INTO users (name,email,password_hash,role) VALUES ('Admin',$1,$2,'admin')",
    [ADMIN_EMAIL, await bcrypt.hash(ADMIN_PASSWORD, 10)]);

  const properties = {}, types = {}, rooms = {};
  for (const name of ['Standard','Deluxe','Suite'])
    types[name] = (await one('INSERT INTO room_types (name) VALUES ($1) RETURNING id', [name])).id;

  for (const r of json('rooms')) {
    properties[r.property] ??= (await one('INSERT INTO properties (name,area) VALUES ($1,$2) RETURNING id', [r.property, r.area])).id;
    const pid = properties[r.property];
    const type = types[standard[r.room_type.trim().toLowerCase()]];
    if (!type) throw new Error(`Unknown room type: ${r.room_type}`);
    await db.query('INSERT INTO room_type_aliases VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [pid, r.room_type, type]);
    rooms[`${r.property}|${r.number}`] = (await one('INSERT INTO rooms (property_id,room_type_id,number,base_rate_inr) VALUES ($1,$2,$3,$4) RETURNING id',
      [pid, type, r.number, baseRate[standard[r.room_type.trim().toLowerCase()]]])).id;
  }

  // Rows are loaded in bulk (one query per table) so it stays fast even when the database is far away.
  const good = { room: [], guest: [], inn: [], out: [], rate: [], cur: [], inr: [], status: [] };
  for (const b of json('bookings')) {
    // do not guess bad dates: keep the record aside for a person to check
    if (b.check_out <= b.check_in) {
      await db.query('INSERT INTO import_issues (reason,raw) VALUES ($1,$2)', ['check_out is not after check_in', b]);
      continue;
    }
    good.room.push(rooms[`${b.property}|${b.number}`]); good.guest.push(b.guest);
    good.inn.push(b.check_in); good.out.push(b.check_out); good.rate.push(b.rate); good.cur.push(b.currency);
    good.inr.push(b.currency === 'USD' ? b.rate * USD_TO_INR : b.rate); good.status.push(b.status);
  }
  await db.query(`INSERT INTO bookings (room_id,guest_name,check_in,check_out,rate,currency,rate_inr,status)
    SELECT * FROM unnest($1::int[],$2::text[],$3::date[],$4::date[],$5::numeric[],$6::text[],$7::numeric[],$8::text[])`,
    [good.room, good.guest, good.inn, good.out, good.rate, good.cur, good.inr, good.status]);

  const reviews = json('reviews');
  await db.query(`INSERT INTO reviews (property_id,guest_name,rating,comment)
    SELECT * FROM unnest($1::int[],$2::text[],$3::int[],$4::text[])`,
    [reviews.map((r) => properties[r.property]), reviews.map((r) => r.guest), reviews.map((r) => r.rating), reviews.map((r) => r.comment)]);

  await db.query('COMMIT');
  console.log(await one(`SELECT (SELECT count(*) FROM properties) AS properties, (SELECT count(*) FROM rooms) AS rooms,
    (SELECT count(*) FROM bookings) AS bookings, (SELECT count(*) FROM import_issues) AS rejected`));
} catch (e) {
  await db.query('ROLLBACK');
  throw e;
} finally {
  await db.end();
}
