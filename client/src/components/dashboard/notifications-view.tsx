'use client';

import {
  Bell,
  CheckCheck,
  ExternalLink,
  Gift,
  Package,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { useToast } from '@/components/providers/toast-provider';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/pagination';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { errorMessage, totalPagesOf, timeAgo } from '@/lib/format';
import { useApiData } from '@/lib/hooks';
import type { NotificationItem, Pagination as PaginationMeta } from '@/lib/types';

interface NotificationResponse {
  items: NotificationItem[];
  unreadCount: number;
  pagination: PaginationMeta;
}

const typeIcons: Record<string, React.ReactNode> = {
  ORDER_PLACED: <Package className="size-4" />,
  ORDER_STATUS_UPDATED: <Package className="size-4" />,
  PAYMENT_SUCCEEDED: <Wallet className="size-4" />,
  PAYMENT_REFUNDED: <Wallet className="size-4" />,
  LISTING_APPROVED: <CheckCheck className="size-4" />,
  LISTING_REJECTED: <ShieldCheck className="size-4" />,
  LISTING_FEATURED: <Star className="size-4" />,
  REVIEW_RECEIVED: <Star className="size-4" />,
  SELLER_APPLICATION_APPROVED: <Store className="size-4" />,
  SELLER_APPLICATION_REJECTED: <Store className="size-4" />,
  SELLER_SUSPENDED: <ShieldCheck className="size-4" />,
  SELLER_RESTORED: <Store className="size-4" />,
};

function NotificationsContent() {
  const { success, error: toastError } = useToast();
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busy, setBusy] = useState(false);

  const query = new URLSearchParams({ page: String(page), limit: '10' });
  if (unreadOnly) query.set('unreadOnly', 'true');
  const state = useApiData<NotificationResponse>(`/api/v1/notifications?${query.toString()}`);

  const items = state.data?.items ?? [];
  const unreadCount = state.data?.unreadCount ?? 0;

  const markRead = async (id: string) => {
    try {
      await apiFetch(`/api/v1/notifications/${id}/read`, { method: 'PATCH' });
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    }
  };

  const markAllRead = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/v1/notifications/read-all', { method: 'PATCH' });
      success('All notifications marked as read.');
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiFetch(`/api/v1/notifications/${id}`, { method: 'DELETE' });
      state.reload();
    } catch (err) {
      toastError(errorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight text-brand-950">
            <Bell className="size-6 text-brand-600" /> Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {unreadCount > 0
              ? `You have ${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}.`
              : 'You are all caught up.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-brand-100 bg-white px-3 py-2 text-xs font-semibold text-brand-900">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(event) => {
                setUnreadOnly(event.target.checked);
                setPage(1);
              }}
              className="size-4 accent-brand-600"
            />
            Unread only
          </label>
          <Button
            variant="outline"
            size="sm"
            loading={busy}
            disabled={unreadCount === 0}
            onClick={() => void markAllRead()}
          >
            <CheckCheck className="size-4" /> Mark all read
          </Button>
        </div>
      </div>

      {state.error ? (
        <ErrorState message={state.error} onRetry={state.reload} />
      ) : state.loading ? (
        <LoadingBlock label="Loading notifications…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-6" />}
          title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
          description={
            unreadOnly
              ? 'You have read everything. Turn off “Unread only” to see older notifications.'
              : 'Order updates, seller decisions and payment receipts will show up here.'
          }
          action={
            unreadOnly ? (
              <Button variant="outline" size="sm" onClick={() => setUnreadOnly(false)}>
                Show all notifications
              </Button>
            ) : (
              <Link href="/listings" className={buttonClasses('primary', 'sm')}>
                Browse listings
              </Link>
            )
          }
        />
      ) : (
        <>
          <div className="space-y-2.5">
            {items.map((item) => (
              <Card
                key={item.id}
                className={cn(
                  'flex flex-col gap-3 p-4 sm:flex-row sm:items-start',
                  !item.isRead && 'border-brand-300 bg-brand-50/50',
                )}
              >
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl',
                    item.isRead ? 'bg-slate-100 text-slate-500' : 'bg-brand-100 text-brand-700',
                  )}
                >
                  {typeIcons[item.type] ?? <Gift className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-brand-950">{item.title}</h2>
                    {!item.isRead ? <span className="size-2 rounded-full bg-brand-500" aria-label="Unread" /> : null}
                  </div>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{item.message}</p>
                  <p className="mt-1.5 text-[11px] text-slate-400">{timeAgo(item.createdAt)}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {item.link ? (
                    <Link
                      href={item.link}
                      onClick={() => {
                        if (!item.isRead) void markRead(item.id);
                      }}
                      className={buttonClasses('outline', 'sm')}
                    >
                      Open <ExternalLink className="size-3" />
                    </Link>
                  ) : null}
                  {!item.isRead ? (
                    <Button variant="ghost" size="sm" onClick={() => void markRead(item.id)}>
                      Mark read
                    </Button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void remove(item.id)}
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Delete notification: ${item.title}`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPagesOf(state.data?.pagination)}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}

export function NotificationsView() {
  return (
    <AuthGuard>
      <NotificationsContent />
    </AuthGuard>
  );
}
