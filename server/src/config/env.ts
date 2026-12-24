import crypto from 'node:crypto';
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SESSION_SECRET: z.string().min(16).optional(),
  TURNSTILE_SECRET_KEY: z.string().default(''),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production' && parsed.data.CORS_ORIGIN.trim() === '*') {
  console.error('FATAL: CORS_ORIGIN cannot be * in production');
  process.exit(1);
}

let sessionSecret = parsed.data.SESSION_SECRET;
if (!sessionSecret) {
  if (parsed.data.NODE_ENV === 'production') {
    sessionSecret = crypto.randomBytes(32).toString('hex');
    console.warn(
      '[TwoRivals] Warning: SESSION_SECRET not set; generated an ephemeral secret for this process.'
    );
  } else {
    sessionSecret = 'dev-insecure-session-secret-change-in-prod';
  }
}

export const env = {
  ...parsed.data,
  SESSION_SECRET: sessionSecret,
};
