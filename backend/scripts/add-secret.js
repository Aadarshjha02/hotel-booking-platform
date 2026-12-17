import { readFileSync, appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const file = new URL('../.env', import.meta.url);
if (/^JWT_SECRET=.+/m.test(readFileSync(file, 'utf8'))) console.log('JWT_SECRET already exists');
else {
  appendFileSync(file, `\nJWT_SECRET=${randomBytes(48).toString('hex')}\n`);
  console.log('JWT_SECRET added to .env');
}
