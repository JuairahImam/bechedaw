'use client';

import { useCallback, useEffect, useState } from 'react';

import { apiFetch } from './api';
import { errorMessage } from './format';

/**
 * Loads a `{ success: true, data: T }` endpoint on mount and whenever the path
 * changes. Pass `null` to skip (e.g. while auth is still resolving).
 */
export function useApiData<T>(path: string | null) {
  const [nonce, setNonce] = useState(0);
  const requestKey = path === null ? null : `${nonce}:${path}`;
  const [result, setResult] = useState<{
    key: string;
    data: T | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (path === null || requestKey === null) return;
    let cancelled = false;
    const key = requestKey;
    apiFetch<{ success: true; data: T }>(path)
      .then((res) => {
        if (!cancelled) setResult({ key, data: res.data, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) setResult({ key, data: null, error: errorMessage(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [path, requestKey]);

  const isCurrent = requestKey !== null && result?.key === requestKey;
  const loading = requestKey !== null && !isCurrent;
  const data = path === null ? null : (result?.data ?? null);
  const error = path === null || loading ? null : (result?.error ?? null);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback(
    (updater: T | null | ((prev: T | null) => T | null)) => {
      setResult((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          data:
            typeof updater === 'function'
              ? (updater as (p: T | null) => T | null)(prev.data)
              : updater,
        };
      });
    },
    [],
  );

  return { data, error, loading, reload, setData };
}

/** Tracks a media query on the client (safe during prerender). */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);

  return matches;
}
