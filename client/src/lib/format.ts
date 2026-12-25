import type {
  ListingCondition,
  OrderStatus,
  Pagination,
  Ref,
} from './types';

/** Formats integer paisa (BDT minor units) as a taka amount. */
export function formatBdt(paisa?: number | null): string {
  const value = typeof paisa === 'number' && Number.isFinite(paisa) ? paisa / 100 : 0;
  const hasFraction = Math.round(value * 100) % 100 !== 0;
  return `৳${value.toLocaleString('en-US', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function bdtToPaisa(value: string | number): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100);
}

export function paisaToBdtInput(paisa?: number | null): string {
  if (typeof paisa !== 'number' || !Number.isFinite(paisa)) return '';
  const value = paisa / 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

export const refId = (ref: Ref | null | undefined): string => {
  if (!ref) return '';
  return typeof ref === 'string' ? ref : ref.id;
};

export const refName = (ref: Ref | null | undefined, fallback = 'Member'): string => {
  if (!ref) return fallback;
  if (typeof ref === 'string') return fallback;
  return ref.businessName || ref.name || ref.email || ref.title || ref.orderNumber || fallback;
};

export const conditionLabels: Record<ListingCondition, string> = {
  NEW: 'Brand New',
  LIKE_NEW: 'Like New',
  GOOD: 'Good',
  FAIR: 'Fair',
};

export const conditionOptions = Object.keys(conditionLabels) as ListingCondition[];

export const DIVISIONS = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Khulna',
  'Barishal',
  'Sylhet',
  'Rangpur',
  'Mymensingh',
];

export const totalPagesOf = (pagination?: Partial<Pagination> | null): number => {
  if (!pagination) return 1;
  if (typeof pagination.totalPages === 'number') return Math.max(1, pagination.totalPages);
  if (typeof pagination.pages === 'number') return Math.max(1, pagination.pages);
  if (pagination.total && pagination.limit) {
    return Math.max(1, Math.ceil(pagination.total / pagination.limit));
  }
  return 1;
};

export const sellerNextStatuses: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ['REJECTED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED'],
  PROCESSING: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
};

export const adminNextStatuses: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ['CONFIRMED', 'CANCELLED', 'REJECTED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'CANCELLED'],
};

export const buyerNextStatuses: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ['CANCELLED'],
  SHIPPED: ['DELIVERED'],
};

export const errorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
};

export const monthLabel = (year: number, month: number): string => {
  const date = new Date(Date.UTC(year, Math.max(0, month - 1), 1));
  return date.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
};

export const initialsOf = (name?: string | null, email?: string | null): string => {
  const source = (name ?? email ?? '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
};
