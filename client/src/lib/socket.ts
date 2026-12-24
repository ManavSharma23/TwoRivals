import { io, Socket } from 'socket.io-client';
import { getPlayerProfile } from './playerProfile';

const TOKEN_KEY = 'tworivals_session_token';

export function getSavedToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveToken(token: string): void {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

function getClientTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

const serverUrl =
  import.meta.env.VITE_SERVER_URL ||
  (typeof window !== 'undefined' ? window.location.origin : '');

export const socket: Socket = io(serverUrl, {
  autoConnect: false,
  transports: ['websocket', 'polling'],
  auth: (cb) => {
    const profile = getPlayerProfile();
    cb({
      token: getSavedToken(),
      timeZone: getClientTimeZone(),
      nickname: profile.nickname || undefined,
    });
  },
});
