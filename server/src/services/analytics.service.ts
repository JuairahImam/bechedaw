import { Types } from 'mongoose';

import { ListingModel } from '../models/listing.model.js';
import { OrderModel } from '../models/order.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { ReviewModel } from '../models/review.model.js';
import { SellerApplicationModel } from '../models/seller-application.model.js';
import { UserModel } from '../models/user.model.js';
import { WishlistModel } from '../models/wishlist.model.js';

const sixMonthsAgo = (): Date => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCMonth(d.getUTCMonth() - 5);
  return d;
};

interface StatusCount {
  _id: string;
  count: number;
}

const toStatusMap = (rows: StatusCount[] = []): Record<string, number> => {
  const result: Record<string, number> = {};
  for (const row of rows) {
    result[row._id] = row.count;
  }
  return result;
};

export const getUserAnalytics = async (userId: string) => {
  const buyerOid = new Types.ObjectId(userId);
  const since = sixMonthsAgo();

  const [[orderFacet], wishlistCount, reviewCount, recentOrders, recentReviews] = await Promise.all([
    OrderModel.aggregate([
      { $match: { buyer: buyerOid } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                totalSpent: {
                  $sum: { $cond: [{ $eq: ['$paymentStatus', 'PAID'] }, '$totalAmount', 0] },
                },
              },
            },
          ],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          monthlySpending: [
            { $match: { createdAt: { $gte: since }, paymentStatus: 'PAID' } },
            {
              $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                amount: { $sum: '$totalAmount' },
                orders: { $sum: 1 },
              },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            {
              $project: {
                _id: 0,
                year: '$_id.year',
                month: '$_id.month',
                amount: 1,
                orders: 1,
              },
            },
          ],
        },
      },
    ]).exec(),
    WishlistModel.countDocuments({ user: buyerOid }).exec(),
    ReviewModel.countDocuments({ reviewer: buyerOid }).exec(),
    OrderModel.find({ buyer: buyerOid })
      .populate('seller', 'name businessName')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean()
      .exec(),
    ReviewModel.find({ reviewer: buyerOid })
      .populate('listing', 'title slug')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean()
      .exec(),
  ]);

  const totals = orderFacet?.totals?.[0] ?? { totalOrders: 0, totalSpent: 0 };

  return {
    totalOrders: totals.totalOrders,
    totalSpent: totals.totalSpent,
    wishlistCount,
    reviewCount,
    ordersByStatus: toStatusMap(orderFacet?.byStatus),
    monthlySpending: orderFacet?.monthlySpending ?? [],
    recentOrders: recentOrders.map((o) => ({
      id: String(o._id),
      orderNumber: o.orderNumber,
      totalAmount: o.totalAmount,
      status: o.status,
      paymentStatus: o.paymentStatus ?? 'PENDING',
      createdAt: o.createdAt,
    })),
    recentReviews: recentReviews.map((r) => ({
      id: String(r._id),
      rating: r.rating,
      comment: r.comment,
      listing: r.listing,
      createdAt: r.createdAt,
    })),
  };
};

export const getSellerAnalytics = async (sellerId: string) => {
  const sellerOid = new Types.ObjectId(sellerId);
  const since = sixMonthsAgo();

  const [[listingFacet], [orderFacet], [ratingSummary], recentOrders] = await Promise.all([
    ListingModel.aggregate([
      { $match: { seller: sellerOid } },
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                totalViews: { $sum: '$viewCount' },
                sold: {
                  $sum: {
                    $cond: [
                      { $or: [{ $eq: ['$stockQuantity', 0] }, { $eq: ['$isAvailable', false] }] },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    ]).exec(),
    OrderModel.aggregate([
      { $match: { seller: sellerOid } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                totalRevenue: {
                  $sum: { $cond: [{ $eq: ['$paymentStatus', 'PAID'] }, '$totalAmount', 0] },
                },
                paidOrders: {
                  $sum: { $cond: [{ $eq: ['$paymentStatus', 'PAID'] }, 1, 0] },
                },
                pendingShipments: {
                  $sum: {
                    $cond: [{ $in: ['$status', ['CONFIRMED', 'PROCESSING']] }, 1, 0],
                  },
                },
              },
            },
          ],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          monthlyTrends: [
            { $match: { createdAt: { $gte: since } } },
            {
              $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                orders: { $sum: 1 },
                revenue: {
                  $sum: { $cond: [{ $eq: ['$paymentStatus', 'PAID'] }, '$totalAmount', 0] },
                },
              },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            {
              $project: {
                _id: 0,
                year: '$_id.year',
                month: '$_id.month',
                orders: 1,
                revenue: 1,
              },
            },
          ],
        },
      },
    ]).exec(),
    ReviewModel.aggregate([
      { $match: { seller: sellerOid, status: 'PUBLISHED' } },
      {
        $group: {
          _id: null,
          totalReviews: { $sum: 1 },
          averageRating: { $avg: '$rating' },
        },
      },
    ]).exec(),
    OrderModel.find({ seller: sellerOid })
      .populate('buyer', 'name')
      .sort({ createdAt: -1 })
      .limit(5)
      .lean()
      .exec(),
  ]);

  const listingStatusMap = toStatusMap(listingFacet?.byStatus);
  const listingTotals = listingFacet?.totals?.[0] ?? { total: 0, totalViews: 0, sold: 0 };
  const orderTotals = orderFacet?.totals?.[0] ?? {
    totalOrders: 0,
    totalRevenue: 0,
    paidOrders: 0,
    pendingShipments: 0,
  };

  return {
    listings: {
      total: listingTotals.total,
      active: listingStatusMap.APPROVED ?? 0,
      pending: listingStatusMap.PENDING ?? 0,
      rejected: listingStatusMap.REJECTED ?? 0,
      archived: listingStatusMap.ARCHIVED ?? 0,
      sold: listingTotals.sold,
      totalViews: listingTotals.totalViews,
      byStatus: listingStatusMap,
    },
    orders: {
      total: orderTotals.totalOrders,
      pendingShipments: orderTotals.pendingShipments,
      byStatus: toStatusMap(orderFacet?.byStatus),
    },
    revenue: {
      totalRevenue: orderTotals.totalRevenue,
      paidOrders: orderTotals.paidOrders,
      currency: 'BDT',
    },
    rating: {
      averageRating:
        ratingSummary?.totalReviews > 0
          ? Number((ratingSummary.averageRating as number).toFixed(2))
          : 0,
      totalReviews: ratingSummary?.totalReviews ?? 0,
    },
    monthlyTrends: orderFacet?.monthlyTrends ?? [],
    recentOrders: recentOrders.map((o) => ({
      id: String(o._id),
      orderNumber: o.orderNumber,
      buyer: o.buyer,
      totalAmount: o.totalAmount,
      status: o.status,
      paymentStatus: o.paymentStatus ?? 'PENDING',
      createdAt: o.createdAt,
    })),
  };
};

export const getAdminAnalytics = async () => {
  const since = sixMonthsAgo();

  const [
    [userFacet],
    [appFacet],
    [listingFacet],
    [orderFacet],
    paymentFacet,
  ] = await Promise.all([
    UserModel.aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalUsers: { $sum: 1 },
                bannedUsers: { $sum: { $cond: [{ $eq: ['$isBanned', true] }, 1, 0] } },
                buyers: { $sum: { $cond: [{ $eq: ['$role', 'USER'] }, 1, 0] } },
                sellers: { $sum: { $cond: [{ $eq: ['$role', 'SELLER'] }, 1, 0] } },
                admins: { $sum: { $cond: [{ $eq: ['$role', 'ADMIN'] }, 1, 0] } },
              },
            },
          ],
          bySellerStatus: [{ $group: { _id: '$sellerStatus', count: { $sum: 1 } } }],
        },
      },
    ]).exec(),
    SellerApplicationModel.aggregate([
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          approvalTrends: [
            { $match: { createdAt: { $gte: since } } },
            {
              $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                submitted: { $sum: 1 },
                approved: { $sum: { $cond: [{ $eq: ['$status', 'APPROVED'] }, 1, 0] } },
                rejected: { $sum: { $cond: [{ $eq: ['$status', 'REJECTED'] }, 1, 0] } },
              },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            {
              $project: {
                _id: 0,
                year: '$_id.year',
                month: '$_id.month',
                submitted: 1,
                approved: 1,
                rejected: 1,
              },
            },
          ],
        },
      },
    ]).exec(),
    ListingModel.aggregate([
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                featured: { $sum: { $cond: [{ $eq: ['$isFeatured', true] }, 1, 0] } },
                sold: {
                  $sum: {
                    $cond: [
                      { $or: [{ $eq: ['$stockQuantity', 0] }, { $eq: ['$isAvailable', false] }] },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
          popularCategories: [
            { $match: { status: 'APPROVED' } },
            { $group: { _id: '$category', count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 8 },
            {
              $lookup: {
                from: 'categories',
                localField: '_id',
                foreignField: '_id',
                as: 'category',
              },
            },
            { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
            {
              $project: {
                _id: 0,
                categoryId: { $toString: '$_id' },
                name: { $ifNull: ['$category.name', 'Uncategorized'] },
                slug: '$category.slug',
                listingCount: '$count',
              },
            },
          ],
          monthlyListings: [
            { $match: { createdAt: { $gte: since } } },
            {
              $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                count: { $sum: 1 },
              },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            { $project: { _id: 0, year: '$_id.year', month: '$_id.month', count: 1 } },
          ],
        },
      },
    ]).exec(),
    OrderModel.aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                totalRevenue: {
                  $sum: { $cond: [{ $eq: ['$paymentStatus', 'PAID'] }, '$totalAmount', 0] },
                },
              },
            },
          ],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          monthlyTrends: [
            { $match: { createdAt: { $gte: since } } },
            {
              $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                orders: { $sum: 1 },
                revenue: {
                  $sum: { $cond: [{ $eq: ['$paymentStatus', 'PAID'] }, '$totalAmount', 0] },
                },
              },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
            {
              $project: {
                _id: 0,
                year: '$_id.year',
                month: '$_id.month',
                orders: 1,
                revenue: 1,
              },
            },
          ],
          topSellers: [
            { $match: { paymentStatus: 'PAID' } },
            {
              $group: {
                _id: '$seller',
                revenue: { $sum: '$totalAmount' },
                orders: { $sum: 1 },
              },
            },
            { $sort: { revenue: -1 } },
            { $limit: 5 },
            {
              $lookup: {
                from: 'user',
                localField: '_id',
                foreignField: '_id',
                as: 'sellerDoc',
              },
            },
            { $unwind: { path: '$sellerDoc', preserveNullAndEmptyArrays: true } },
            {
              $project: {
                _id: 0,
                sellerId: { $toString: '$_id' },
                name: '$sellerDoc.name',
                businessName: '$sellerDoc.businessName',
                revenue: 1,
                orders: 1,
              },
            },
          ],
        },
      },
    ]).exec(),
    PaymentModel.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: { $sum: '$amount' },
        },
      },
    ]).exec(),
  ]);

  const userTotals = userFacet?.totals?.[0] ?? {
    totalUsers: 0,
    bannedUsers: 0,
    buyers: 0,
    sellers: 0,
    admins: 0,
  };
  const sellerStatusMap = toStatusMap(userFacet?.bySellerStatus);
  const appStatusMap = toStatusMap(appFacet?.byStatus);
  const listingStatusMap = toStatusMap(listingFacet?.byStatus);
  const listingTotals = listingFacet?.totals?.[0] ?? { total: 0, featured: 0, sold: 0 };
  const orderTotals = orderFacet?.totals?.[0] ?? { totalOrders: 0, totalRevenue: 0 };

  const paymentByStatus: Record<string, { count: number; amount: number }> = {};
  for (const row of (paymentFacet as Array<{ _id: string; count: number; amount: number }>) ?? []) {
    paymentByStatus[row._id] = { count: row.count, amount: row.amount };
  }

  return {
    users: {
      total: userTotals.totalUsers,
      buyers: userTotals.buyers,
      sellers: userTotals.sellers,
      admins: userTotals.admins,
      banned: userTotals.bannedUsers,
      sellerStatuses: sellerStatusMap,
    },
    sellerApplications: {
      pending: appStatusMap.PENDING ?? 0,
      approved: appStatusMap.APPROVED ?? 0,
      rejected: appStatusMap.REJECTED ?? 0,
      suspended: appStatusMap.SUSPENDED ?? 0,
      approvalTrends: appFacet?.approvalTrends ?? [],
    },
    listings: {
      total: listingTotals.total,
      active: listingStatusMap.APPROVED ?? 0,
      pending: listingStatusMap.PENDING ?? 0,
      rejected: listingStatusMap.REJECTED ?? 0,
      archived: listingStatusMap.ARCHIVED ?? 0,
      sold: listingTotals.sold,
      featured: listingTotals.featured,
      byStatus: listingStatusMap,
      popularCategories: listingFacet?.popularCategories ?? [],
      monthlyListings: listingFacet?.monthlyListings ?? [],
    },
    orders: {
      total: orderTotals.totalOrders,
      byStatus: toStatusMap(orderFacet?.byStatus),
      monthlyTrends: orderFacet?.monthlyTrends ?? [],
    },
    revenue: {
      totalRevenue: orderTotals.totalRevenue,
      paidTransactions: paymentByStatus.PAID?.count ?? 0,
      refundedAmount: paymentByStatus.REFUNDED?.amount ?? 0,
      currency: 'BDT',
      topSellers: orderFacet?.topSellers ?? [],
    },
  };
};
