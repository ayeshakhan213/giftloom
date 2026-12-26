import bcrypt from 'bcryptjs';
import { z } from 'zod';

export const passwordSchema = z.string().refine(value => [...value].length >= 12, 'Use at least 12 characters.')
  .refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 UTF-8 bytes.');
export const hashPassword = password => bcrypt.hash(password, 12);
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash);
