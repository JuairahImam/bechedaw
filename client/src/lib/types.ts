/** Shared domain types mirroring the Bechedaw server API responses. */

export type Role = 'USER' | 'SELLER' | 'ADMIN';
export type SellerStatus = 'NOT_APPLIED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
export type ListingStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
export type ListingCondition = 'NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR';
export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REJECTED';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | 'CANCELLED';
export type PaymentProvider = 'STRIPE' | 'SSLCOMMERZ';
export type ReviewStatus = 'PUBLISHED' | 'HIDDEN';

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages?: number;
  pages?: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}

/** Populated reference returned by the API (or a raw id string). */
export type Ref = string | {
  id: string;
  name?: string;
  businessName?: string;
  email?: string;
  slug?: string;
  title?: string;
  orderNumber?: string;
  status?: string;
  profileImage?: string | null;
};

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  parentCategory: string | null;
  isActive: boolean;
  sortOrder: number;
  listingCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListingImage {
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

export interface Listing {
  id: string;
  seller: Ref;
  title: string;
  slug: string;
  description: string;
  category: Ref;
  price: number;
  originalPrice?: number;
  condition: ListingCondition;
  images: ListingImage[];
  location: ListingLocation;
  status: ListingStatus;
  isAvailable: boolean;
  isFeatured: boolean;
  featureRequestedAt?: string;
  stockQuantity?: number;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
  rejectionReason?: string;
  moderatedBy?: Ref;
  moderatedAt?: string;
  moderationNote?: string;
}

export interface Profile {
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

export interface SafeUser {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  sellerStatus: SellerStatus;
  isBanned: boolean;
  isVerified: boolean;
}

export interface ManagedSeller {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  sellerStatus: SellerStatus;
  isBanned: boolean;
  isVerified: boolean;
  businessName: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface SellerApplication {
  id: string;
  userId: string;
  status: SellerStatus;
  statement?: string;
  businessName?: string;
  businessDescription?: string;
  nidOrDocument?: string;
  decidedAt?: string;
  decidedBy?: string;
  decisionNote?: string;
  suspendedAt?: string;
  suspendedBy?: string;
  restoredAt?: string;
  restoredBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ListingStats {
  totalApprovedListings: number;
  byCategory: Array<{ categoryId: string; name?: string; count: number }>;
  byCondition: Array<{ condition: ListingCondition; count: number }>;
  minPrice: number | null;
  maxPrice: number | null;
}

export interface OrderItem {
  listingId: string;
  title: string;
  slug?: string;
  image?: string;
  sellerId?: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface DeliveryAddress {
  recipient: string;
  phone: string;
  address: string;
  division?: string;
  district?: string;
}

export interface OrderStatusEntry {
  status: OrderStatus;
  at: string;
  note?: string;
  changedBy?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  buyer: Ref;
  seller: Ref;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  deliveryAddress: DeliveryAddress;
  buyerMessage?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  statusHistory: OrderStatusEntry[];
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export type PaymentGateways = Record<PaymentProvider, {
  configured: boolean;
  mode: 'sandbox' | 'live' | 'unknown';
}>;

export interface Payment {
  id: string;
  order: Ref;
  buyer: Ref;
  seller: Ref;
  provider: PaymentProvider;
  transactionId: string;
  providerTransactionId?: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  verifiedAt?: string;
  refundState?: 'REQUESTING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';
  refundReference?: string;
  failureReason?: string;
  providerResponse?: Record<string, string | undefined>;
  createdAt: string;
  updatedAt: string;
}

export interface Receipt {
  receiptNumber: string;
  transactionId: string;
  provider: PaymentProvider;
  paidAt: string;
  currency: string;
  amount: number;
  amountFormatted: string;
  order: {
    id: string;
    orderNumber: string;
    subtotal: number;
    deliveryFee: number;
    totalAmount: number;
    deliveryAddress: DeliveryAddress;
    items: Array<{ title: string; unitPrice: number; quantity: number; lineTotal: number }>;
  };
  buyer: Ref;
  seller: Ref;
}

export interface RatingSummary {
  averageRating: number;
  totalReviews: number;
  positivePercentage: number;
  breakdown: Record<'1' | '2' | '3' | '4' | '5', number>;
}

export interface Review {
  id: string;
  orderId?: string;
  listing: Ref;
  reviewer: Ref;
  seller: Ref;
  rating: number;
  comment: string;
  status: ReviewStatus;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export interface UploadResult {
  url: string;
  publicId?: string;
  provider: string;
  kind: 'image' | 'document';
  originalName: string;
  mimeType: string;
  size: number;
}

export interface AssistantReply {
  reply: string;
  mode: 'gemini' | 'catalog_fallback';
  exactMatch: boolean;
  recommendedListings: Listing[];
  suggestedCategories: Array<{ id: string; name: string; slug: string }>;
}

export interface MonthlyPoint {
  year: number;
  month: number;
  orders?: number;
  revenue?: number;
  amount?: number;
  count?: number;
  submitted?: number;
  approved?: number;
  rejected?: number;
}

export interface UserAnalytics {
  totalOrders: number;
  totalSpent: number;
  wishlistCount: number;
  reviewCount: number;
  ordersByStatus: Record<string, number>;
  monthlySpending: MonthlyPoint[];
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    totalAmount: number;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    createdAt: string;
  }>;
  recentReviews: Array<{
    id: string;
    rating: number;
    comment: string;
    listing: Ref;
    createdAt: string;
  }>;
}

export interface SellerAnalytics {
  listings: {
    total: number;
    active: number;
    pending: number;
    rejected: number;
    archived: number;
    sold: number;
    totalViews: number;
    byStatus: Record<string, number>;
  };
  orders: {
    total: number;
    pendingShipments: number;
    byStatus: Record<string, number>;
  };
  revenue: {
    totalRevenue: number;
    paidOrders: number;
    currency: string;
  };
  rating: {
    averageRating: number;
    totalReviews: number;
  };
  monthlyTrends: MonthlyPoint[];
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    buyer: Ref;
    totalAmount: number;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    createdAt: string;
  }>;
}

export interface AdminAnalytics {
  users: {
    total: number;
    buyers: number;
    sellers: number;
    admins: number;
    banned: number;
    sellerStatuses: Record<string, number>;
  };
  sellerApplications: {
    pending: number;
    approved: number;
    rejected: number;
    suspended: number;
    approvalTrends: MonthlyPoint[];
  };
  listings: {
    total: number;
    active: number;
    pending: number;
    rejected: number;
    archived: number;
    sold: number;
    featured: number;
    byStatus: Record<string, number>;
    popularCategories: Array<{ categoryId: string; name: string; slug?: string; listingCount: number }>;
    monthlyListings: MonthlyPoint[];
  };
  orders: {
    total: number;
    byStatus: Record<string, number>;
    monthlyTrends: MonthlyPoint[];
  };
  revenue: {
    totalRevenue: number;
    paidTransactions: number;
    refundedAmount: number;
    currency: string;
    topSellers: Array<{
      sellerId: string;
      name?: string;
      businessName?: string;
      revenue: number;
      orders: number;
    }>;
  };
}

export interface AdminSellerOverview {
  seller: SafeUser;
  listings: Array<{
    id: string;
    title: string;
    slug: string;
    price: number;
    status: ListingStatus;
    isAvailable: boolean;
    isFeatured: boolean;
    viewCount: number;
    category: Ref;
    createdAt: string;
  }>;
  sales: Array<{
    id: string;
    orderNumber: string;
    buyer: Ref;
    totalAmount: number;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    createdAt: string;
  }>;
}
