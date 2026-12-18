import multer from 'multer';
import { randomBytes } from 'node:crypto';
import { mkdirSync, unlinkSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError } from './errors.js';

export const uploadDir = fileURLToPath(new URL('../uploads', import.meta.url));
mkdirSync(uploadDir, { recursive: true });
const types = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

// Files go to disk for now. The saved URL is the only thing the rest of the app uses,
// so this can be swapped for cloud storage when we deploy.
export const imageUpload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) => cb(null, randomBytes(16).toString('hex') + (types[file.mimetype] || '')),
  }),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => (types[file.mimetype] ? cb(null, true) : cb(new HttpError(400, 'Only JPG, PNG or WebP images'))),
}).single('image');

export const removeFile = (url) => { try { unlinkSync(join(uploadDir, url.replace('/uploads/', ''))); } catch {} };
