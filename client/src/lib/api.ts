const rawApiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/** Public backend base URL (no trailing slash), inlined at build time. */
export const API_URL = rawApiUrl.replace(/\/+$/, '');

export interface ApiErrorPayload {
  success?: false;
  error?: {
    code?: string;
    message?: string;
  };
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
 * Fetches a JSON endpoint from the Bechedaw API. Sends cookies for Better Auth
 * session flows and surfaces the server's { error: { code, message } } shape.
 */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers = new Headers(init.headers);

  if (init.body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: init.credentials ?? 'include',
  });

  const payload = (await response.json().catch(() => null)) as
    | (T & ApiErrorPayload)
    | null;

  if (!response.ok) {
    throw new ApiClientError(
      payload?.error?.message ?? `API request failed with status ${response.status}`,
      response.status,
      payload?.error?.code,
    );
  }

  if (payload === null) {
    throw new ApiClientError('API returned an empty or invalid JSON response', response.status);
  }

  return payload as T;
}
