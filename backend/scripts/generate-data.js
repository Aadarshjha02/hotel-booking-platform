// Makes the sample "raw" records, including messy ones. Same output every run.
import { writeFileSync } from 'node:fs';

let s = 42;
const rand = (n) => (s = (s * 48271) % 2147483647) % n;
const pick = (a) => a[rand(a.length)];
const day = (n) => new Date(Date.UTC(2026, 8, 1 + n)).toISOString().slice(0, 10);

const areas = ['Colaba','Fort','Marine Lines','Worli','Dadar','Bandra','Khar','Santacruz','Juhu','Andheri','Powai','Goregaon','Malad','Borivali'];
// different names used by different properties for the same room type
const names = { Standard: ['Standard','Classic Room','Std'], Deluxe: ['Deluxe','Superior','DLX'], Suite: ['Suite','Executive Suite','Royal Suite'] };
const price = { Standard: 3500, Deluxe: 5200, Suite: 9000 };
const guests = ['Asha','Rohan','Meera','Kabir','Nisha','Vikram','Sara','Dev'];

const rooms = [], bookings = [], reviews = [];
areas.forEach((area, p) => {
  const property = `Harbour Stays ${area}`;
  let number = 101;
  for (const type of Object.keys(names)) {
    const alias = names[type][p % 3];
    for (let i = 0; i < 3; i++, number++) {
      rooms.push({ property, area, number: String(number), room_type: alias });
      for (let d = rand(5); d < 150; ) {
        const nights = 1 + rand(4);
        const usd = rand(6) === 0;
        const rate = usd ? Math.round(price[type] / 85) : price[type];
        bookings.push({ property, number: String(number), guest: pick(guests),
          check_in: day(d), check_out: day(d + nights), rate, currency: usd ? 'USD' : 'INR',
          status: rand(12) === 0 ? 'cancelled' : d + nights < 108 ? 'checked_out' : 'confirmed' });
        d += nights + rand(5);
      }
    }
  }
  for (let i = 0; i < 6; i++)
    reviews.push({ property, guest: pick(guests), rating: 3 + rand(3), comment: pick(['Clean room','Helpful staff','Good location','Slow check-in']) });
});
// messy case: check-out before check-in
for (let i = 0; i < bookings.length; i += 97)
  [bookings[i].check_in, bookings[i].check_out] = [bookings[i].check_out, bookings[i].check_in];

for (const [file, data] of Object.entries({ rooms, bookings, reviews }))
  writeFileSync(new URL(`../data/${file}.json`, import.meta.url), JSON.stringify(data, null, 1));
console.log(`rooms ${rooms.length}, bookings ${bookings.length}, reviews ${reviews.length}`);
