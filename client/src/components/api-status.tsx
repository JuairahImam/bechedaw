'use client';

import { useEffect, useState } from 'react';

import { API_URL, apiFetch } from '@/lib/api';

type ConnectionState =
  | { status: 'loading' }
  | {
      status: 'connected';
      health: { service: string; environment: string };
      authOk: boolean;
      categories: number;
      listings: number;
    }
  | { status: 'error'; message: string };

interface HealthResponse {
  status: string;
  service: string;
  environment: string;
}

interface AuthOkResponse {
  ok: boolean;
}

interface CategoriesResponse {
  success: boolean;
  data: { total: number };
}

interface ListingsResponse {
  success: boolean;
  data: { pagination: { total: number } };
}

export default function ApiStatus() {
  const [connection, setConnection] = useState<ConnectionState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const [health, auth, categories, listings] = await Promise.all([
          apiFetch<HealthResponse>('/health'),
          apiFetch<AuthOkResponse>('/api/auth/ok'),
          apiFetch<CategoriesResponse>('/api/v1/categories'),
          apiFetch<ListingsResponse>('/api/v1/listings?limit=1'),
        ]);

        if (!active) return;
        setConnection({
          status: 'connected',
          health: { service: health.service, environment: health.environment },
          authOk: auth.ok,
          categories: categories.data.total,
          listings: listings.data.pagination.total,
        });
      } catch (error) {
        if (!active) return;
        setConnection({
          status: 'error',
          message: error instanceof Error ? error.message : 'Unable to reach the API',
        });
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mx-auto w-full max-w-6xl px-6 py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              Live API connection
            </p>
            <p className="mt-1 break-all text-sm text-zinc-600 dark:text-zinc-300">
              {API_URL}
            </p>
          </div>
          {connection.status === 'loading' && (
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-zinc-400" />
              Connecting…
            </span>
          )}
          {connection.status === 'connected' && (
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Live API connected
            </span>
          )}
          {connection.status === 'error' && (
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-red-300 bg-red-50 px-3 py-1 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              API connection failed
            </span>
          )}
        </div>

        {connection.status === 'connected' && (
          <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-4">
            <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <dt className="text-zinc-500 dark:text-zinc-400">Service</dt>
              <dd className="mt-1 font-medium">{connection.health.service}</dd>
            </div>
            <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <dt className="text-zinc-500 dark:text-zinc-400">Environment</dt>
              <dd className="mt-1 font-medium">{connection.health.environment}</dd>
            </div>
            <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <dt className="text-zinc-500 dark:text-zinc-400">Categories</dt>
              <dd className="mt-1 font-medium">{connection.categories}</dd>
            </div>
            <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
              <dt className="text-zinc-500 dark:text-zinc-400">Auth endpoint</dt>
              <dd className="mt-1 font-medium">
                {connection.authOk ? 'Reachable' : 'Unavailable'}
              </dd>
            </div>
          </dl>
        )}

        {connection.status === 'error' && (
          <p className="mt-4 text-sm text-red-600 dark:text-red-400">
            {connection.message}
          </p>
        )}
      </div>
    </section>
  );
}
