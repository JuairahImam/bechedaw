import { Types } from 'mongoose';
import type { z } from 'zod';

import { badRequest, conflict, forbidden, notFound } from '../lib/http-error.js';
import { withTransaction } from '../lib/transaction.js';
import { OrderModel } from '../models/order.model.js';
import { ReviewModel, type ReviewDocument } from '../models/review.model.js';
import type { ReviewStatus } from '../types/domain.js';
import type {
  adminReviewQuerySchema,
  createReviewSchema,
  reviewQuerySchema,
  updateReviewSchema,
} from '../validation/review.schemas.js';
import { recordAudit } from './audit.service.js';
import { paginationMeta } from './listing.service.js';
import { createNotification } from './notification.service.js';

type CreateReviewInput = z.infer<typeof createReviewSchema>;
type UpdateReviewInput = z.infer<typeof updateReviewSchema>;
type ReviewQuery = z.infer<typeof reviewQuerySchema>;
type AdminReviewQuery = z.infer<typeof adminReviewQuerySchema>;

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;

interface ReviewViewDoc extends Omit<ReviewDocument, 'listing' | 'reviewer' | 'seller'> {
  _id: unknown;
  listing: unknown;
  reviewer: unknown;
  seller: unknown;
}

const refNode = (value: unknown) => {
  if (value && typeof value === 'object' && '_id' in value) {
    const ref = value as {
      _id: unknown;
      name?: string;
      profileImage?: string | null;
      title?: string;
      slug?: string;
      businessName?: string;
    };
    return {
      id: String(ref._id),
      ...(ref.name ? { name: ref.name } : {}),
      ...(ref.profileImage ? { profileImage: ref.profileImage } : {}),
      ...(ref.title ? { title: ref.title } : {}),
      ...(ref.slug ? { slug: ref.slug } : {}),
      ...(ref.businessName ? { businessName: ref.businessName } : {}),
    };
  }
  return String(value);
};

const toReviewView = (doc: ReviewViewDoc) => ({
  id: String(doc._id),
  ...(doc.order ? { orderId: String(doc.order) } : {}),
  listing: refNode(doc.listing),
  reviewer: refNode(doc.reviewer),
  seller: refNode(doc.seller),
  rating: doc.rating,
  comment: doc.comment,
  status: doc.status,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const aggregateRatingSummary = async (match: Record<string, unknown>) => {
  const [summary] = await ReviewModel.aggregate([
    { $match: { ...match, status: 'PUBLISHED' } },
    {
      $group: {
        _id: null,
        totalReviews: { $sum: 1 },
        averageRating: { $avg: '$rating' },
        positiveCount: { $sum: { $cond: [{ $gte: ['$rating', 4] }, 1, 0] } },
        r1: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
        r2: { $sum: { $cond: [{ $eq: ['$rating', 2] }, 1, 0] } },
        r3: { $sum: { $cond: [{ $eq: ['$rating', 3] }, 1, 0] } },
        r4: { $sum: { $cond: [{ $eq: ['$rating', 4] }, 1, 0] } },
        r5: { $sum: { $cond: [{ $eq: ['$rating', 5] }, 1, 0] } },
      },
    },
  ]).exec();

  const totalReviews = summary?.totalReviews ?? 0;
  return {
    averageRating: totalReviews > 0 ? Number((summary.averageRating as number).toFixed(2)) : 0,
    totalReviews,
    positivePercentage:
      totalReviews > 0 ? Math.round(((summary.positiveCount as number) / totalReviews) * 100) : 0,
    breakdown: {
      1: summary?.r1 ?? 0,
      2: summary?.r2 ?? 0,
      3: summary?.r3 ?? 0,
      4: summary?.r4 ?? 0,
      5: summary?.r5 ?? 0,
    },
  };
};

export const createReview = async (reviewerId: string, input: CreateReviewInput) => {
  const order = await OrderModel.findById(input.orderId).lean().exec();
  if (!order) throw notFound('Order not found');

  if (String(order.buyer) !== reviewerId) {
    throw forbidden('Only the order buyer can submit a review', 'ORDER_ACCESS_DENIED');
  }

  if (order.status !== 'DELIVERED') {
    throw conflict('Reviews can only be submitted for delivered orders', 'ORDER_NOT_DELIVERED');
  }

  const targetListingId = input.listingId
    ? order.items.find((item) => String(item.listing) === input.listingId)?.listing
    : order.items[0]?.listing;

  if (!targetListingId) {
    throw badRequest('Listing does not belong to this order', 'LISTING_NOT_IN_ORDER');
  }

  const existingByOrder = await ReviewModel.findOne({ order: order._id }).lean().exec();
  if (existingByOrder) {
    throw conflict('You have already reviewed this order', 'REVIEW_ALREADY_EXISTS');
  }

  const existingByListing = await ReviewModel.findOne({
    listing: targetListingId,
    reviewer: new Types.ObjectId(reviewerId),
  })
    .lean()
    .exec();
  if (existingByListing) {
    throw conflict('You have already reviewed this listing', 'REVIEW_ALREADY_EXISTS');
  }

  try {
    const [created] = await ReviewModel.create([
      {
        order: order._id,
        listing: targetListingId,
        reviewer: new Types.ObjectId(reviewerId),
        seller: order.seller,
        rating: input.rating,
        comment: input.comment,
        status: 'PUBLISHED',
      },
    ]);

    await createNotification({
      recipientId: String(order.seller),
      type: 'REVIEW_RECEIVED',
      title: `New ${input.rating}-Star Review`,
      message: `A buyer left a ${input.rating}/5 review on order ${order.orderNumber}.`,
      link: `/listings/${String(targetListingId)}`,
    });

    const populated = await ReviewModel.findById(created._id)
      .populate('listing', 'title slug')
      .populate('reviewer', 'name profileImage')
      .populate('seller', 'name businessName')
      .lean()
      .exec();

    return toReviewView(populated as unknown as ReviewViewDoc);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw conflict('A review already exists for this order or listing', 'REVIEW_ALREADY_EXISTS');
    }
    throw error;
  }
};

export const listListingReviews = async (listingId: string, query: ReviewQuery) => {
  const filter = { listing: new Types.ObjectId(listingId), status: 'PUBLISHED' as const };
  const [docs, total, summary] = await Promise.all([
    ReviewModel.find(filter)
      .populate('listing', 'title slug')
      .populate('reviewer', 'name profileImage')
      .populate('seller', 'name businessName')
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
    ReviewModel.countDocuments(filter).exec(),
    aggregateRatingSummary({ listing: new Types.ObjectId(listingId) }),
  ]);

  return {
    items: docs.map((doc) => toReviewView(doc as unknown as ReviewViewDoc)),
    summary,
    pagination: paginationMeta(query.page, query.limit, total),
  };
};

export const listSellerReviews = async (sellerId: string, query: ReviewQuery) => {
  const filter = { seller: new Types.ObjectId(sellerId), status: 'PUBLISHED' as const };
  const [docs, total, trustScore] = await Promise.all([
    ReviewModel.find(filter)
      .populate('listing', 'title slug')
      .populate('reviewer', 'name profileImage')
      .populate('seller', 'name businessName')
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
    ReviewModel.countDocuments(filter).exec(),
    aggregateRatingSummary({ seller: new Types.ObjectId(sellerId) }),
  ]);

  return {
    items: docs.map((doc) => toReviewView(doc as unknown as ReviewViewDoc)),
    trustScore,
    pagination: paginationMeta(query.page, query.limit, total),
  };
};

export const listTestimonials = async (limit = 6) => {
  const safeLimit = Math.min(Math.max(limit, 1), 12);
  const docs = await ReviewModel.find({ status: 'PUBLISHED', rating: { $gte: 4 } })
    .populate('listing', 'title slug')
    .populate('reviewer', 'name profileImage')
    .populate('seller', 'name businessName')
    .sort({ rating: -1, createdAt: -1 })
    .limit(safeLimit)
    .lean()
    .exec();

  return docs.map((doc) => toReviewView(doc as unknown as ReviewViewDoc));
};

export const listMyReviews = async (reviewerId: string, query: ReviewQuery) => {
  const filter = { reviewer: new Types.ObjectId(reviewerId) };
  const [docs, total] = await Promise.all([
    ReviewModel.find(filter)
      .populate('listing', 'title slug')
      .populate('reviewer', 'name profileImage')
      .populate('seller', 'name businessName')
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
    ReviewModel.countDocuments(filter).exec(),
  ]);

  return {
    items: docs.map((doc) => toReviewView(doc as unknown as ReviewViewDoc)),
    pagination: paginationMeta(query.page, query.limit, total),
  };
};

export const updateMyReview = async (
  reviewId: string,
  reviewerId: string,
  patch: UpdateReviewInput,
) => {
  const existing = await ReviewModel.findById(reviewId).lean().exec();
  if (!existing) throw notFound('Review not found');
  if (String(existing.reviewer) !== reviewerId) {
    throw forbidden('You can only update your own review', 'REVIEW_ACCESS_DENIED');
  }

  const updated = await ReviewModel.findByIdAndUpdate(
    reviewId,
    { $set: patch },
    { returnDocument: 'after' },
  )
    .populate('listing', 'title slug')
    .populate('reviewer', 'name profileImage')
    .populate('seller', 'name businessName')
    .lean()
    .exec();

  return toReviewView(updated as unknown as ReviewViewDoc);
};

export const deleteMyReview = async (reviewId: string, reviewerId: string) => {
  const existing = await ReviewModel.findById(reviewId).lean().exec();
  if (!existing) throw notFound('Review not found');
  if (String(existing.reviewer) !== reviewerId) {
    throw forbidden('You can only delete your own review', 'REVIEW_ACCESS_DENIED');
  }

  await ReviewModel.deleteOne({ _id: reviewId }).exec();
  return { id: reviewId, deleted: true };
};

export const listAdminReviews = async (query: AdminReviewQuery) => {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.rating !== undefined) filter.rating = query.rating;
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.comment = new RegExp(escaped, 'i');
  }

  const [docs, total] = await Promise.all([
    ReviewModel.find(filter)
      .populate('listing', 'title slug')
      .populate('reviewer', 'name profileImage')
      .populate('seller', 'name businessName')
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
    ReviewModel.countDocuments(filter).exec(),
  ]);

  return {
    items: docs.map((doc) => toReviewView(doc as unknown as ReviewViewDoc)),
    pagination: paginationMeta(query.page, query.limit, total),
  };
};

export const updateReviewStatus = async (
  reviewId: string,
  adminId: string,
  status: ReviewStatus,
  note?: string,
) =>
  withTransaction(async (session) => {
    const updated = await ReviewModel.findByIdAndUpdate(
      reviewId,
      { $set: { status } },
      { returnDocument: 'after', session },
    )
      .populate('listing', 'title slug')
      .populate('reviewer', 'name profileImage')
      .populate('seller', 'name businessName')
      .lean()
      .exec();

    if (!updated) throw notFound('Review not found');

    await recordAudit(
      {
        actorId: adminId,
        action: `REVIEW_${status}`,
        targetType: 'review',
        targetId: reviewId,
        note,
      },
      session,
    );

    return toReviewView(updated as unknown as ReviewViewDoc);
  });

export const adminDeleteReview = async (reviewId: string, adminId: string) =>
  withTransaction(async (session) => {
    const existing = await ReviewModel.findById(reviewId, null, { session }).lean().exec();
    if (!existing) throw notFound('Review not found');

    await ReviewModel.deleteOne({ _id: reviewId }, { session }).exec();
    await recordAudit(
      {
        actorId: adminId,
        action: 'REVIEW_DELETED',
        targetType: 'review',
        targetId: reviewId,
      },
      session,
    );

    return { id: reviewId, deleted: true };
  });
