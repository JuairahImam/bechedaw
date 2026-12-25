'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { apiFetch } from '@/lib/api';
import { errorMessage } from '@/lib/format';
import type { Listing, Pagination } from '@/lib/types';

import { useAuth } from './auth-provider';
import { useToast } from './toast-provider';

interface WishlistEntry extends Listing {
  wishlistedAt: string;
}

interface WishlistContextValue {
  ids: ReadonlySet<string>;
  ready: boolean;
  isWishlisted: (listingId: string) => boolean;
  toggle: (listingId: string, title?: string) => Promise<boolean>;
  refresh: () => Promise<void>;
}

const EMPTY_IDS: ReadonlySet<string> = new Set<string>();

async function loadWishlistIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  let page = 1;
  let pages = 1;
  do {
    const res = await apiFetch<{ success: true; data: { items: WishlistEntry[]; pagination: Pagination } }>(
      `/api/v1/wishlist?limit=100&page=${page}`,
    );
    for (const item of res.data.items) ids.add(item.id);
    pages = res.data.pagination.pages ?? res.data.pagination.totalPages ?? 1;
    page += 1;
  } while (page <= pages);
  return ids;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { status, profile } = useAuth();
  const { success, error: toastError } = useToast();
  const userId = status === 'authenticated' ? (profile?.id ?? null) : null;
  const [loaded, setLoaded] = useState<{ userId: string; ids: Set<string> } | null>(null);

  const ids: ReadonlySet<string> = userId && loaded?.userId === userId ? loaded.ids : EMPTY_IDS;
  const ready =
    status === 'unauthenticated' ? true : Boolean(userId && loaded?.userId === userId);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadWishlistIds()
      .then((ids) => {
        if (!cancelled) setLoaded({ userId, ids });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ userId, ids: new Set() });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const ids = await loadWishlistIds();
      setLoaded((prev) =>
        prev && prev.userId !== userId ? prev : { userId, ids },
      );
    } catch {
      setLoaded((prev) =>
        prev && prev.userId !== userId ? prev : { userId, ids: new Set() },
      );
    }
  }, [userId]);

  const toggle = useCallback(
    async (listingId: string, title?: string): Promise<boolean> => {
      if (status !== 'authenticated' || !userId) {
        toastError('Sign in to save items to your wishlist.');
        return false;
      }
      const wasSaved = ids.has(listingId);
      const updateIds = (mutate: (set: Set<string>) => void) => {
        setLoaded((prev) => {
          const next = new Set(prev?.userId === userId ? prev.ids : []);
          mutate(next);
          return { userId, ids: next };
        });
      };
      updateIds((set) => {
        if (wasSaved) set.delete(listingId);
        else set.add(listingId);
      });
      try {
        if (wasSaved) {
          await apiFetch(`/api/v1/wishlist/${listingId}`, { method: 'DELETE' });
          success(title ? `Removed "${title}" from wishlist` : 'Removed from wishlist');
        } else {
          await apiFetch(`/api/v1/wishlist/${listingId}`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          success(title ? `Saved "${title}" to wishlist` : 'Saved to wishlist');
        }
        return true;
      } catch (err) {
        updateIds((set) => {
          if (wasSaved) set.add(listingId);
          else set.delete(listingId);
        });
        toastError(errorMessage(err));
        return false;
      }
    },
    [ids, status, success, toastError, userId],
  );

  const value = useMemo<WishlistContextValue>(
    () => ({
      ids,
      ready,
      isWishlisted: (listingId: string) => ids.has(listingId),
      toggle,
      refresh,
    }),
    [ids, ready, toggle, refresh],
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist(): WishlistContextValue {
  const value = useContext(WishlistContext);
  if (!value) throw new Error('useWishlist must be used inside WishlistProvider');
  return value;
}
