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
