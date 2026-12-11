import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  SESSION_SECRET: z.string().min(16).default('dev-insecure-session-secret-change-in-prod'),
  TURNSTILE_SECRET_KEY: z.string().default(''),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production') {
  if (parsed.data.CORS_ORIGIN === '*') {
    console.error('FATAL: CORS_ORIGIN cannot be * in production');
    process.exit(1);
  }
  if (parsed.data.SESSION_SECRET === 'dev-insecure-session-secret-change-in-prod') {
    console.error('FATAL: SESSION_SECRET must be set in production');
    process.exit(1);
  }
}

export const env = parsed.data;
