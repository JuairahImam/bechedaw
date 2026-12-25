const STORAGE_KEY = 'bechedaw.access_token';

let currentToken: string | null = null;
let hydrated = false;
const listeners = new Set<() => void>();

const loadFromStorage = (): string | null => {
  if (!hydrated && typeof window !== 'undefined') {
    hydrated = true;
    try {
      currentToken = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      currentToken = null;
    }
  }
  return currentToken;
};

export const getAccessToken = (): string | null => loadFromStorage();

export const setAccessToken = (token: string | null): void => {
  hydrated = true;
  currentToken = token;
  try {
    if (typeof window !== 'undefined') {
      if (token) window.localStorage.setItem(STORAGE_KEY, token);
      else window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage can be unavailable in private contexts; keep the in-memory token.
  }
  listeners.forEach((listener) => listener());
};

export const clearAccessToken = (): void => setAccessToken(null);

export const subscribeAccessToken = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
