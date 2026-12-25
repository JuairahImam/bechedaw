'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

const STORAGE_KEY = 'bechedaw.cart.v1';

export interface CartItem {
  listingId: string;
  title: string;
  slug?: string;
  price: number;
  image?: string;
  quantity: number;
  stockQuantity?: number;
  sellerId?: string;
  sellerName?: string;
  location?: string;
}

interface CartContextValue {
  items: CartItem[];
  ready: boolean;
  count: number;
  subtotal: number;
  addItem: (item: Omit<CartItem, 'quantity'>, quantity?: number) => void;
  updateQuantity: (listingId: string, quantity: number) => void;
  removeItem: (listingId: string) => void;
  clearCart: () => void;
}

interface CartSnapshot {
  items: CartItem[];
  ready: boolean;
}

const SERVER_SNAPSHOT: CartSnapshot = { items: [], ready: false };
let clientSnapshot: CartSnapshot | null = null;
const cartListeners = new Set<() => void>();

function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CartItem).listingId === 'string' &&
        typeof (item as CartItem).price === 'number' &&
        typeof (item as CartItem).quantity === 'number',
    );
  } catch {
    return [];
  }
}

function getCartSnapshot(): CartSnapshot {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;
  if (!clientSnapshot) {
    let items: CartItem[] = [];
    try {
      items = parseStoredCart(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      // Storage may be unavailable (private mode); cart still works in memory.
    }
    clientSnapshot = { items, ready: true };
  }
  return clientSnapshot;
}

function getServerCartSnapshot(): CartSnapshot {
  return SERVER_SNAPSHOT;
}

function subscribeCart(listener: () => void): () => void {
  cartListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    clientSnapshot = { items: parseStoredCart(event.newValue), ready: true };
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    cartListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

function updateCart(updater: (items: CartItem[]) => CartItem[]): void {
  if (typeof window === 'undefined') return;
  const current = getCartSnapshot();
  const nextItems = updater(current.items);
  if (nextItems === current.items) return;
  clientSnapshot = { items: nextItems, ready: true };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextItems));
  } catch {
    // Storage may be unavailable (private mode); cart still works in memory.
  }
  cartListeners.forEach((listener) => listener());
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { items, ready } = useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getServerCartSnapshot,
  );

  const addItem = useCallback(
    (item: Omit<CartItem, 'quantity'>, quantity = 1) => {
      updateCart((list) => {
        const existing = list.find((entry) => entry.listingId === item.listingId);
        const cap = item.stockQuantity && item.stockQuantity > 0 ? item.stockQuantity : 99;
        if (existing) {
          return list.map((entry) =>
            entry.listingId === item.listingId
              ? { ...entry, ...item, quantity: Math.min(cap, entry.quantity + quantity) }
              : entry,
          );
        }
        return [...list, { ...item, quantity: Math.min(cap, Math.max(1, quantity)) }];
      });
    },
    [],
  );

  const updateQuantity = useCallback((listingId: string, quantity: number) => {
    updateCart((list) =>
      list.map((entry) => {
        if (entry.listingId !== listingId) return entry;
        const cap = entry.stockQuantity && entry.stockQuantity > 0 ? entry.stockQuantity : 99;
        return { ...entry, quantity: Math.max(1, Math.min(cap, quantity)) };
      }),
    );
  }, []);

  const removeItem = useCallback((listingId: string) => {
    updateCart((list) => list.filter((entry) => entry.listingId !== listingId));
  }, []);

  const clearCart = useCallback(() => {
    updateCart((list) => (list.length === 0 ? list : []));
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    return { items, ready, count, subtotal, addItem, updateQuantity, removeItem, clearCart };
  }, [items, ready, addItem, updateQuantity, removeItem, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used inside CartProvider');
  return value;
}
