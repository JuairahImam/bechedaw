export const ROLES = ['USER', 'SELLER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const SELLER_STATUSES = [
  'NOT_APPLIED',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
] as const;
export type SellerStatus = (typeof SELLER_STATUSES)[number];

export const LISTING_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'ARCHIVED'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const LISTING_CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'] as const;
export type ListingCondition = (typeof LISTING_CONDITIONS)[number];

export const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REJECTED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED', 'CANCELLED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_PROVIDERS = ['STRIPE', 'SSLCOMMERZ'] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const REVIEW_STATUSES = ['PUBLISHED', 'HIDDEN'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/** ISO 4217 code used for all monetary fields in this application. */
export const CURRENCY = 'BDT' as const;
export type Currency = typeof CURRENCY;

/**
 * All money is stored as a non-negative integer in minor units (BDT paisa):
 * 100 paisa = 1 BDT. Never store floats for money.
 */
export type MoneyMinorUnits = number;

export interface ImageMetadata {
  url: string;
  publicId?: string;
  alt?: string;
  sortOrder: number;
}

export interface ListingLocation {
  division: string;
  district: string;
  area: string;
  address?: string;
}

/** Identity safe to return to clients. Never contains auth secrets or hashes. */
export interface SafeUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  sellerStatus: SellerStatus;
  isBanned: boolean;
  isVerified: boolean;
}

/** Safe, self-owned profile data. Never contains credentials or documents. */
export interface SafeProfile {
  id: string;
  name: string | null;
  email: string;
  role: Role;
  sellerStatus: SellerStatus;
  profileImage: string | null;
  phone: string | null;
  address: string | null;
  businessName?: string | null;
  businessDescription?: string | null;
}
