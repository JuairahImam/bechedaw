import { randomBytes } from 'node:crypto';

import { Types } from 'mongoose';
import type { z } from 'zod';

import { badRequest, conflict, forbidden, notFound } from '../lib/http-error.js';
import { paginationMeta } from '../lib/pagination.js';
import { withTransaction, type OptionalSession } from '../lib/transaction.js';
import { CategoryModel } from '../models/category.model.js';
import { ListingModel } from '../models/listing.model.js';
import type { ListingStatus } from '../types/domain.js';
import {
  createListingSchema,
  paginationSchema,
  updateListingSchema,
  type ModerationQuery,
  type SearchQuery,
} from '../validation/listing.schemas.js';
import { recordAudit } from './audit.service.js';
import { createNotification } from './notification.service.js';

type CreateInput = z.infer<typeof createListingSchema>;
type UpdateInput = z.infer<typeof updateListingSchema>;
type Pagination = z.infer<typeof paginationSchema>;

/** Visibility rule shared by public listing discovery and wishlist reads/writes. */
export const LISTING_PUBLIC_FILTER = { status: 'APPROVED', isAvailable: true } as const;

export interface ListingViewDoc {
  _id: unknown;
  seller: unknown;
  title: string;
  slug: string;
  description: string;
  category: unknown;
  price: number;
  originalPrice?: number;
  condition: string;
  images: Array<{ url: string; publicId?: string; alt?: string; sortOrder: number }>;
  location: unknown;
  status: ListingStatus;
  isAvailable: boolean;
  isFeatured?: boolean;
  featureRequestedAt?: Date;
  stockQuantity?: number;
  viewCount: number;
  createdAt: Date;
  updatedAt: Date;
  rejectionReason?: string;
  moderatedBy?: unknown;
  moderatedAt?: Date;
  moderationNote?: string;
}

const refView = (value: unknown): { id: string; name?: string; slug?: string } | string => {
  if (value && typeof value === 'object' && '_id' in value) {
    const ref = value as { _id: unknown; name?: string; slug?: string };
    return {
      id: String(ref._id),
      ...(ref.name ? { name: ref.name } : {}),
      ...(ref.slug ? { slug: ref.slug } : {}),
    };
  }
  return String(value);
};

export const toPublicListingView = (doc: ListingViewDoc) => toView(doc, false);

const toView = (doc: ListingViewDoc, includeModeration: boolean) => ({
  id: String(doc._id),
  seller: refView(doc.seller),
  title: doc.title,
  slug: doc.slug,
  description: doc.description,
  category: refView(doc.category),
  price: doc.price,
  ...(doc.originalPrice !== undefined ? { originalPrice: doc.originalPrice } : {}),
  condition: doc.condition,
  images: doc.images,
  location: doc.location,
  status: doc.status,
  isAvailable: doc.isAvailable,
  isFeatured: doc.isFeatured ?? false,
  ...(doc.stockQuantity !== undefined ? { stockQuantity: doc.stockQuantity } : {}),
  viewCount: doc.viewCount,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
  ...(includeModeration
    ? {
        ...(doc.featureRequestedAt ? { featureRequestedAt: doc.featureRequestedAt } : {}),
        ...(doc.rejectionReason ? { rejectionReason: doc.rejectionReason } : {}),
        ...(doc.moderatedBy ? { moderatedBy: refView(doc.moderatedBy) } : {}),
        ...(doc.moderatedAt ? { moderatedAt: doc.moderatedAt } : {}),
        ...(doc.moderationNote ? { moderationNote: doc.moderationNote } : {}),
      }
    : {}),
});

const paginationOf = (pagination: Pagination, total: number) => ({
  page: pagination.page,
  limit: pagination.limit,
  total,
  pages: Math.ceil(total / pagination.limit),
});

export const safeProjection = '-moderatedBy -moderatedAt -moderationNote -rejectionReason';

const generateUniqueSlug = async (title: string, session: OptionalSession): Promise<string> => {
  const base =
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'listing';

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = `${base}-${randomBytes(3).toString('hex')}`;
    const existing = await ListingModel.findOne({ slug }, null, { session }).lean().exec();
    if (!existing) return slug;
  }

  throw new Error('Unable to generate a unique listing slug');
};

const assertCategoryActive = async (categoryId: string, session: OptionalSession): Promise<void> => {
  const category = await CategoryModel.findOne(
    { _id: categoryId, isActive: true },
    null,
    { session },
  )
    .lean()
    .exec();
  if (!category) throw badRequest('Category not found or inactive', 'INVALID_CATEGORY');
};

export const createListing = async (sellerId: string, input: CreateInput) =>
  withTransaction(async (session) => {
    await assertCategoryActive(input.category, session);
    const slug = await generateUniqueSlug(input.title, session);

    const created = await ListingModel.create(
      [
        {
          ...input,
          seller: new Types.ObjectId(sellerId),
          slug,
          status: 'PENDING',
          viewCount: 0,
          isAvailable: input.isAvailable,
        },
      ],
      { session },
    );

    return toView(created[0] as unknown as ListingViewDoc, true);
  });

export const listMyListings = async (sellerId: string, pagination: Pagination) => {
  const filter = { seller: new Types.ObjectId(sellerId) };
  const docs = await ListingModel.find(filter)
    .sort({ createdAt: -1 })
    .skip((pagination.page - 1) * pagination.limit)
    .limit(pagination.limit)
    .lean()
    .exec();
  const total = await ListingModel.countDocuments(filter).exec();

  return {
    items: docs.map((doc) => toView(doc as unknown as ListingViewDoc, true)),
    pagination: paginationOf(pagination, total),
  };
};

export const getMyListing = async (id: string, sellerId: string) => {
  const doc = await ListingModel.findOne({ _id: id, seller: new Types.ObjectId(sellerId) })
    .lean()
    .exec();
  if (!doc) throw notFound('Listing not found');
  return toView(doc as unknown as ListingViewDoc, true);
};

const MEANINGFUL_FIELDS = [
  'title',
  'description',
  'category',
  'price',
  'originalPrice',
  'condition',
  'images',
  'location',
] as const;

export const updateMyListing = async (id: string, sellerId: string, input: UpdateInput) => {
  return withTransaction(async (session) => {
    const existing = await ListingModel.findOne({ _id: id, seller: new Types.ObjectId(sellerId) }, null, {
      session,
    })
      .lean()
      .exec();
    if (!existing) throw notFound('Listing not found');
    if (existing.status === 'ARCHIVED') throw conflict('Archived listings cannot be edited', 'ARCHIVED');

    if (
      input.category &&
      !(await CategoryModel.exists({ _id: input.category, isActive: true }).session(session ?? null))
    ) {
      throw badRequest('Category not found or inactive', 'INVALID_CATEGORY');
    }

    if (
      input.originalPrice !== undefined &&
      input.originalPrice !== null &&
      input.originalPrice < (input.price ?? existing.price)
    ) {
      throw badRequest('originalPrice must be greater than or equal to price', 'INVALID_ORIGINAL_PRICE');
    }

    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined) continue;
      if (value === null) {
        unset[key] = 1;
      } else {
        set[key] = value;
      }
    }

    const changed = MEANINGFUL_FIELDS.some((field) => {
      if (!(field in input)) return false;
      const next = input[field];
      const current = (existing as unknown as Record<string, unknown>)[field];
      if (next === null) return current !== undefined;
      return JSON.stringify(next) !== JSON.stringify(current);
    });

    if (changed && (existing.status === 'APPROVED' || existing.status === 'REJECTED')) {
      set.status = 'PENDING';
      for (const field of ['moderatedBy', 'moderatedAt', 'moderationNote', 'rejectionReason']) {
        unset[field] = 1;
      }
    }

    const update: Record<string, unknown> = {};
    if (Object.keys(set).length > 0) update.$set = set;
    if (Object.keys(unset).length > 0) update.$unset = unset;

    const updated = await ListingModel.findOneAndUpdate(
      { _id: id, seller: new Types.ObjectId(sellerId) },
      update,
      { returnDocument: 'after', session },
    )
      .lean()
      .exec();

    return toView(updated as unknown as ListingViewDoc, true);
  });
};

export const archiveMyListing = async (id: string, sellerId: string) =>
  withTransaction(async (session) => {
    const existing = await ListingModel.findOne({ _id: id, seller: new Types.ObjectId(sellerId) }, null, {
      session,
    })
      .lean()
      .exec();
    if (!existing) throw notFound('Listing not found');
    if (existing.status === 'ARCHIVED') throw conflict('Listing is already archived', 'ARCHIVED');

    const archived = await ListingModel.findOneAndUpdate(
      { _id: id, seller: new Types.ObjectId(sellerId) },
      { $set: { status: 'ARCHIVED' } },
      { returnDocument: 'after', session },
    )
      .lean()
      .exec();

    return toView(archived as unknown as ListingViewDoc, true);
  });

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SORTS: Record<SearchQuery['sort'], Record<string, 1 | -1>> = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: -1 },
  popular: { viewCount: -1, _id: -1 },
};

const resolveCategoryFilter = async (value: string | undefined): Promise<Types.ObjectId | undefined> => {
  if (!value) return undefined;
  if (/^[0-9a-fA-F]{24}$/.test(value)) return new Types.ObjectId(value);

  const category = await CategoryModel.findOne({ slug: value }).lean().exec();
  if (!category) throw badRequest('Category not found', 'INVALID_CATEGORY');
  return new Types.ObjectId(String(category._id));
};

export { paginationMeta };

const searchPaginationOf = (query: SearchQuery, total: number) =>
  paginationMeta(query.page, query.limit, total);

export const listPublicListings = async (query: SearchQuery) => {
  const filter: Record<string, unknown> = { ...LISTING_PUBLIC_FILTER };

  const category = await resolveCategoryFilter(query.category);
  if (category) filter.category = category;
  if (query.condition) filter.condition = query.condition;
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const price: Record<string, number> = {};
    if (query.minPrice !== undefined) price.$gte = query.minPrice;
    if (query.maxPrice !== undefined) price.$lte = query.maxPrice;
    filter.price = price;
  }
  if (query.division) filter['location.division'] = query.division;
  if (query.district) filter['location.district'] = query.district;
  if (query.area) filter['location.area'] = query.area;
  if (query.featured !== undefined) filter.isFeatured = query.featured;
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ title: pattern }, { description: pattern }];
  }

  const docs = await ListingModel.find(filter)
    .select(safeProjection)
    .populate('seller', 'name')
    .populate('category', 'name slug')
    .sort(SORTS[query.sort])
    .skip((query.page - 1) * query.limit)
    .limit(query.limit)
    .lean()
    .exec();
  const total = await ListingModel.countDocuments(filter).exec();

  return {
    items: docs.map((doc) => toView(doc as unknown as ListingViewDoc, false)),
    pagination: searchPaginationOf(query, total),
  };
};

export const getListingStats = async () => {
  const [result] = await ListingModel.aggregate([
    { $match: { ...LISTING_PUBLIC_FILTER } },
    {
      $facet: {
        total: [{ $count: 'count' }],
        byCategory: [
          { $group: { _id: '$category', count: { $sum: 1 } } },
          {
            $lookup: {
              from: 'categories',
              localField: '_id',
              foreignField: '_id',
              as: 'category',
            },
          },
          {
            $project: {
              categoryId: { $toString: '$_id' },
              name: { $arrayElemAt: ['$category.name', 0] },
              count: 1,
              _id: 0,
            },
          },
          { $sort: { count: -1, name: 1 } },
        ],
        byCondition: [
          { $group: { _id: '$condition', count: { $sum: 1 } } },
          { $project: { condition: '$_id', count: 1, _id: 0 } },
          { $sort: { count: -1, condition: 1 } },
        ],
        priceRange: [
          { $group: { _id: null, minPrice: { $min: '$price' }, maxPrice: { $max: '$price' } } },
        ],
      },
    },
  ]);

  const facet = (result ?? {}) as {
    total?: Array<{ count: number }>;
    byCategory?: Array<{ categoryId: string; name?: string; count: number }>;
    byCondition?: Array<{ condition: string; count: number }>;
    priceRange?: Array<{ minPrice: number; maxPrice: number }>;
  };

  return {
    totalApprovedListings: facet.total?.[0]?.count ?? 0,
    byCategory: facet.byCategory ?? [],
    byCondition: facet.byCondition ?? [],
    minPrice: facet.priceRange?.[0]?.minPrice ?? null,
    maxPrice: facet.priceRange?.[0]?.maxPrice ?? null,
  };
};

export const getPublicListing = async (id: string) => {
  const doc = await ListingModel.findOneAndUpdate(
    { _id: id, ...LISTING_PUBLIC_FILTER },
    { $inc: { viewCount: 1 } },
    { returnDocument: 'after' },
  )
    .select(safeProjection)
    .populate('seller', 'name')
    .populate('category', 'name slug')
    .lean()
    .exec();

  if (!doc) throw notFound('Listing not found');
  return toView(doc as unknown as ListingViewDoc, false);
};

const MODERATION_SORTS: Record<ModerationQuery['sort'], Record<string, 1 | -1>> = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: -1 },
  popular: { viewCount: -1, _id: -1 },
};

export const listForModeration = async (query: ModerationQuery) => {
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.condition) filter.condition = query.condition;
  if (query.seller) filter.seller = new Types.ObjectId(query.seller);
  if (query.category) {
    const category = await resolveCategoryFilter(query.category);
    if (category) filter.category = category;
  }
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ title: pattern }, { description: pattern }];
  }

  const [docs, total] = await Promise.all([
    ListingModel.find(filter)
      .populate('seller', 'name')
      .populate('category', 'name slug')
      .sort(MODERATION_SORTS[query.sort])
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean()
      .exec(),
    ListingModel.countDocuments(filter).exec(),
  ]);

  return {
    items: docs.map((doc) => toView(doc as unknown as ListingViewDoc, true)),
    pagination: paginationMeta(query.page, query.limit, total),
  };
};

export const getForModeration = async (id: string) => {
  const doc = await ListingModel.findById(id)
    .populate('seller', 'name')
    .populate('category', 'name slug')
    .lean()
    .exec();
  if (!doc) throw notFound('Listing not found');
  return toView(doc as unknown as ListingViewDoc, true);
};

const assertModeratable = (listing: ListingViewDoc, adminId: string): void => {
  if (
    refView(listing.seller) === adminId ||
    (listing.seller !== null &&
      typeof listing.seller === 'object' &&
      'id' in listing.seller &&
      listing.seller.id === adminId)
  ) {
    throw forbidden('Cannot moderate your own listing', 'SELF_MODERATION');
  }
};

export const approveListing = async (id: string, adminId: string, note?: string) =>
  withTransaction(async (session) => {
    const listing = await ListingModel.findById(id, null, { session }).lean().exec();
    if (!listing) throw notFound('Listing not found');
    if (listing.status === 'ARCHIVED') throw conflict('Archived listings cannot be approved', 'ARCHIVED');
    if (listing.status === 'APPROVED') throw conflict('Listing is already approved', 'INVALID_TRANSITION');
    assertModeratable(listing as unknown as ListingViewDoc, adminId);

    const updated = await ListingModel.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'APPROVED',
          moderatedBy: new Types.ObjectId(adminId),
          moderatedAt: new Date(),
          ...(note ? { moderationNote: note } : {}),
        },
        $unset: { rejectionReason: 1 },
      },
      { returnDocument: 'after', session },
    )
      .lean()
      .exec();

    await recordAudit(
      { actorId: adminId, action: 'LISTING_APPROVED', targetType: 'listing', targetId: id, note },
      session,
    );
    await createNotification(
      {
        recipientId: String(listing.seller),
        type: 'LISTING_APPROVED',
        title: 'Listing Approved',
        message: `Your listing "${listing.title}" is now live on the marketplace.`,
        link: `/listings/${id}`,
      },
      session,
    );

    return toView(updated as unknown as ListingViewDoc, true);
  });

export const rejectListing = async (id: string, adminId: string, reason: string) =>
  withTransaction(async (session) => {
    const listing = await ListingModel.findById(id, null, { session }).lean().exec();
    if (!listing) throw notFound('Listing not found');
    if (listing.status === 'ARCHIVED') throw conflict('Archived listings cannot be rejected', 'ARCHIVED');
    if (listing.status === 'REJECTED') throw conflict('Listing is already rejected', 'INVALID_TRANSITION');
    assertModeratable(listing as unknown as ListingViewDoc, adminId);

    const updated = await ListingModel.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'REJECTED',
          rejectionReason: reason,
          moderatedBy: new Types.ObjectId(adminId),
          moderatedAt: new Date(),
        },
      },
      { returnDocument: 'after', session },
    )
      .lean()
      .exec();

    await recordAudit(
      { actorId: adminId, action: 'LISTING_REJECTED', targetType: 'listing', targetId: id, note: reason },
      session,
    );
    await createNotification(
      {
        recipientId: String(listing.seller),
        type: 'LISTING_REJECTED',
        title: 'Listing Rejected',
        message: `Your listing "${listing.title}" was rejected: ${reason}`,
        link: `/dashboard/seller/listings`,
      },
      session,
    );

    return toView(updated as unknown as ListingViewDoc, true);
  });

export const setListingFeatured = async (id: string, adminId: string, isFeatured: boolean) =>
  withTransaction(async (session) => {
    const listing = await ListingModel.findById(id, null, { session }).lean().exec();
    if (!listing) throw notFound('Listing not found');
    if (isFeatured && listing.status !== 'APPROVED') {
      throw conflict('Only approved listings can be featured', 'INVALID_TRANSITION');
    }

    const updated = await ListingModel.findByIdAndUpdate(
      id,
      { $set: { isFeatured }, $unset: { featureRequestedAt: 1 } },
      { returnDocument: 'after', session },
    )
      .populate('seller', 'name')
      .populate('category', 'name slug')
      .lean()
      .exec();

    await recordAudit(
      {
        actorId: adminId,
        action: isFeatured ? 'LISTING_FEATURED' : 'LISTING_UNFEATURED',
        targetType: 'listing',
        targetId: id,
      },
      session,
    );
    if (isFeatured) {
      await createNotification(
        {
          recipientId: String(listing.seller),
          type: 'LISTING_FEATURED',
          title: 'Listing Featured',
          message: `Your listing "${listing.title}" is now featured on the homepage.`,
          link: `/listings/${id}`,
        },
        session,
      );
    }

    return toView(updated as unknown as ListingViewDoc, true);
  });

export const adminRemoveListing = async (id: string, adminId: string, reason?: string) =>
  withTransaction(async (session) => {
    const listing = await ListingModel.findById(id, null, { session }).lean().exec();
    if (!listing) throw notFound('Listing not found');
    if (listing.status === 'ARCHIVED') throw conflict('Listing is already archived', 'ARCHIVED');

    const updated = await ListingModel.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'ARCHIVED',
          isAvailable: false,
          isFeatured: false,
          moderatedBy: new Types.ObjectId(adminId),
          moderatedAt: new Date(),
          ...(reason ? { moderationNote: reason } : {}),
        },
      },
      { returnDocument: 'after', session },
    )
      .populate('seller', 'name')
      .populate('category', 'name slug')
      .lean()
      .exec();

    await recordAudit(
      { actorId: adminId, action: 'LISTING_REMOVED', targetType: 'listing', targetId: id, note: reason },
      session,
    );

    return toView(updated as unknown as ListingViewDoc, true);
  });

export const requestListingFeature = async (id: string, sellerId: string) => {
  const listing = await ListingModel.findOneAndUpdate(
    { _id: id, seller: sellerId, status: 'APPROVED', isAvailable: true,
      isFeatured: { $ne: true }, featureRequestedAt: { $exists: false } },
    { $set: { featureRequestedAt: new Date() } },
    { returnDocument: 'after' },
  ).populate('seller', 'name').populate('category', 'name slug').lean().exec();
  if (!listing) throw conflict('Only your available, approved, unfeatured listings can be requested once', 'FEATURE_REQUEST_UNAVAILABLE');
  return toView(listing as unknown as ListingViewDoc, true);
};
