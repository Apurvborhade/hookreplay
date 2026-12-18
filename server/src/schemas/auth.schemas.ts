import { z } from 'zod';
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from '../config/constants.js';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX_LENGTH)
  .pipe(z.email('must be a valid email address'));

export const registerSchema = z.object({
  email,
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .refine(
      (value) => Buffer.byteLength(value, 'utf8') <= PASSWORD_MAX_BYTES,
      `must be at most ${PASSWORD_MAX_BYTES} bytes`,
    ),
});

// Login does not repeat the sign-up rules, so it reveals nothing about them.
export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'is required'),
});

export type Credentials = z.infer<typeof registerSchema>;
