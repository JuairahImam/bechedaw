import { AuditLogModel } from '../models/audit-log.model.js';
import { CategoryModel } from '../models/category.model.js';
import { ListingModel } from '../models/listing.model.js';
import { NotificationModel } from '../models/notification.model.js';
import { OrderModel } from '../models/order.model.js';
import { PrivateDocumentModel } from '../models/private-document.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { ReviewModel } from '../models/review.model.js';
import { SellerApplicationModel } from '../models/seller-application.model.js';
import { UserModel } from '../models/user.model.js';
import { WishlistModel } from '../models/wishlist.model.js';

const MANAGED_MODELS = [
  UserModel,
  SellerApplicationModel,
  AuditLogModel,
  CategoryModel,
  ListingModel,
  NotificationModel,
  ReviewModel,
  WishlistModel,
  OrderModel,
  PaymentModel,
  PrivateDocumentModel,
];

const isDuplicateIndexError = (error: unknown): boolean => {
  const code = (error as { code?: number } | null)?.code;
  return code === 85 || code === 86; // IndexOptionsConflict / IndexKeySpecsConflict
};

/**
 * Creates declared indexes once, after the database connection is established.
 * Re-running is safe: duplicate/conflicting legacy definitions are reported
 * clearly, while any other failure aborts startup.
 */
export const ensureIndexes = async (): Promise<void> => {
  const results = await Promise.allSettled(MANAGED_MODELS.map((model) => model.init()));
  const failures = results.filter(
    (result): result is PromiseRejectedResult => result.status === 'rejected',
  );

  if (failures.length === 0) {
    return;
  }

  if (failures.every((failure) => isDuplicateIndexError(failure.reason))) {
    console.warn(
      `[indexes] ${failures.length} duplicate/conflicting legacy index definition(s) ignored; existing indexes preserved.`,
    );
    return;
  }

  const details = failures
    .filter((failure) => !isDuplicateIndexError(failure.reason))
    .map((failure) => (failure.reason instanceof Error ? failure.reason.message : 'unknown error'));

  throw new Error(`Index initialization failed: ${details.join('; ')}`);
};
