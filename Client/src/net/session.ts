// The seat you hold in a game, kept for this browser tab so a dropped
// connection or a page reload can take it back. sessionStorage is per tab:
// a second tab starts fresh instead of taking the seat away from the first.

const KEY = 'ember.session';

export interface Session {
  code: string;
  token: string;
}

export function loadSession(): Session | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Session> | null;
    return value && typeof value.code === 'string' && typeof value.token === 'string'
      ? { code: value.code, token: value.token }
      : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // Storage blocked: reconnecting still works until the page is reloaded.
  }
}

export function clearSession(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
