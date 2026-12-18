import { z } from 'zod';
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const id = z.coerce.number().int().positive();
export const today = () => new Date().toISOString().slice(0, 10);
const date = z.iso.date();
export const dateRange = z.object({ check_in: date, check_out: date })
  .refine((v) => v.check_out > v.check_in, { message: 'check_out must be after check_in', path: ['check_out'] });
export const paging = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(12) });
