import { env } from '../config/env.js';

export async function verifyTurnstileToken(token?: string, remoteIp?: string): Promise<boolean> {
  if (env.NODE_ENV !== 'production') {
    return true;
  }
  if (!env.TURNSTILE_SECRET_KEY) {
    // Turnstile not configured; allow instant play without CAPTCHA widget
    return true;
  }
  if (!token) {
    return false;
  }

  try {
    const form = new URLSearchParams();
    form.set('secret', env.TURNSTILE_SECRET_KEY);
    form.set('response', token);
    if (remoteIp) form.set('remoteip', remoteIp);

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
