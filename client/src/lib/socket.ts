import { io, Socket } from 'socket.io-client';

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

const serverUrl = import.meta.env.VITE_SERVER_URL || '';

export const socket: Socket = io(serverUrl, {
  autoConnect: false,
  auth: (cb) => {
    cb({ token: getSavedToken() });
  },
});
