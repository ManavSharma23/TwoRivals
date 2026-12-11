import crypto from 'node:crypto';
import { env } from '../config/env.js';

export function signSessionToken(playerId: string, secret: string = env.SESSION_SECRET): string {
  const sig = crypto.createHmac('sha256', secret).update(playerId).digest('hex');
  return `${playerId}.${sig}`;
}

export function verifySessionToken(token: string, secret: string = env.SESSION_SECRET): string | null {
  if (typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const playerId = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!playerId || !providedSig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(playerId).digest('hex');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  return playerId;
}

export function generateGuestName(playerId: string): string {
  const hash = crypto.createHash('sha256').update(playerId).digest('hex').slice(0, 4).toUpperCase();
  return `Rival_${hash}`;
}
