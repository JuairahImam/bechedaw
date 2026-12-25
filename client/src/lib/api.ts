import { clearAccessToken, getAccessToken, setAccessToken } from './token-store';

const rawApiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/** Public backend base URL (no trailing slash), inlined at build time. */
export const API_URL = rawApiUrl.replace(/\/+$/, '');

export interface ApiErrorPayload {
  success?: false;
  error?: {
    code?: string;
    message?: string;
  };
  message?: string;
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Exchanges the Better Auth session cookie for a short-lived JWT. Used on
 * boot, after sign-in and once on a 401 to refresh an expired token.
 */
export async function refreshAccessToken(): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/api/auth/token`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (!response.ok) {
      clearAccessToken();
      return null;
    }
    const payload = (await response.json().catch(() => null)) as { token?: string } | null;
    if (!payload?.token) {
      clearAccessToken();
      return null;
    }
    setAccessToken(payload.token);
    return payload.token;
  } catch {
    return null;
  }
}

const requestWithToken = async (path: string, init: RequestInit): Promise<Response> => {
  const url = `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers = new Headers(init.headers);

  if (init.body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getAccessToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  return fetch(url, {
    ...init,
    headers,
    credentials: init.credentials ?? 'include',
    cache: init.cache ?? 'no-store',
  });
};

/**
 * Fetches a JSON endpoint from the Bechedaw API. Attaches the stored JWT,
 * refreshes it once through Better Auth on a 401, sends cookies for session
 * flows and surfaces the server's { error: { code, message } } shape.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response = await requestWithToken(path, init);

  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await requestWithToken(path, init);
    }
  }

  if (response.status === 204) return undefined as T;

  const payload = (await response.json().catch(() => null)) as
    | (T & ApiErrorPayload)
    | null;

  if (!response.ok) {
    throw new ApiClientError(
      payload?.error?.message ?? payload?.message ?? `API request failed with status ${response.status}`,
      response.status,
      payload?.error?.code,
    );
  }

  if (payload === null) {
    throw new ApiClientError('API returned an empty or invalid JSON response', response.status);
  }

  return payload as T;
}

export async function apiDownload(path: string, filename: string): Promise<void> {
  let response = await requestWithToken(path, {});
  if (response.status === 401 && await refreshAccessToken()) response = await requestWithToken(path, {});
  if (!response.ok) throw new ApiClientError('Unable to download document', response.status);
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
