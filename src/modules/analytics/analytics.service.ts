import { ObjectId, type Collection } from "mongodb";
import { listingsCollection } from "../listings/listings.model.ts";
import { ordersCollection } from "../orders/orders.model.ts";
import { reviewsCollection } from "../reviews/reviews.model.ts";
import { usersCollection } from "../users/users.model.ts";
import type { ChartPoint, ListingCounts, OrderTotals } from "./analytics.model.ts";

// Which records to count, for example { sellerId } for one seller or {} for all.
type Match = Record<string, unknown>;

const MONTHS = 6;
const LIVE = ["approved", "active"];
// Rejected and deleted listings are left out of every count.
const COUNTED = { status: { $in: [...LIVE, "pending", "sold"] } };

const isPaid = { $eq: ["$paymentStatus", "paid"] };

// Adds 1 (or the given value) only when the condition is true.
const sumIf = (condition: object, value: number | string = 1) => ({
  $sum: { $cond: [condition, value, 0] },
});

// The first day of a month. 0 is this month, 5 is five months ago (UTC time).
const startOfMonth = (monthsAgo: number) => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1));
};

// Adds up one value per month for the last 6 months. Empty months are 0.
const loadMonthly = async (
  collection: Collection<any>,
  match: Match,
  value: number | string = 1,
  dateField = "createdAt"
): Promise<ChartPoint[]> => {
  const rows = await collection
    .aggregate<{ _id: string; value: number }>([
      { $match: { ...match, [dateField]: { $gte: startOfMonth(MONTHS - 1) } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: `$${dateField}` } },
          value: { $sum: value },
        },
      },
    ])
    .toArray();

  return Array.from({ length: MONTHS }, (_, index) => {
    const month = startOfMonth(MONTHS - 1 - index).toISOString().slice(0, 7);
    return {
      label: month, // "2026-12"
      value: rows.find((row) => row._id === month)?.value ?? 0,
    };
  });
};

// Counts all orders, but only paid orders count as money.
const loadOrderTotals = async (match: Match): Promise<OrderTotals> => {
  const [totals] = await ordersCollection
    .aggregate<OrderTotals>([
      { $match: match },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          paidAmount: sumIf(isPaid, "$amount"),
          pendingShipments: sumIf({
            $and: [isPaid, { $eq: ["$orderStatus", "confirmed"] }],
          }),
        },
      },
      { $project: { _id: 0 } },
    ])
    .toArray();
  return totals ?? { orders: 0, paidAmount: 0, pendingShipments: 0 };
};

const loadListingCounts = async (match: Match): Promise<ListingCounts> => {
  const [counts] = await listingsCollection
    .aggregate<ListingCounts>([
      { $match: match },
      {
        $group: {
          _id: null,
          active: sumIf({ $in: ["$status", LIVE] }),
          pending: sumIf({ $eq: ["$status", "pending"] }),
          sold: sumIf({ $eq: ["$status", "sold"] }),
        },
      },
      { $project: { _id: 0 } },
    ])
    .toArray();
  return counts ?? { active: 0, pending: 0, sold: 0 };
};

// The 5 newest orders, without the delivery address.
const loadRecentOrders = (match: Match) =>
  ordersCollection
    .find(match)
    .sort({ createdAt: -1 })
    .limit(5)
    .project({
      listingTitle: 1,
      amount: 1,
      orderStatus: 1,
      paymentStatus: 1,
      createdAt: 1,
    })
    .toArray();

export const loadBuyerOverview = async (userId: string) => {
  const buyerId = new ObjectId(userId);
  const [totals, monthlySpent, recentOrders, recentReviews, wishlist] =
    await Promise.all([
      loadOrderTotals({ buyerId }),
      loadMonthly(ordersCollection, { buyerId, paymentStatus: "paid" }, "$amount"),
      loadRecentOrders({ buyerId }),
      reviewsCollection
        .aggregate([
          { $match: { reviewerId: buyerId, isRemoved: { $ne: true } } },
          { $sort: { createdAt: -1 } },
          { $limit: 3 },
          {
            $lookup: {
              from: "orders",
              localField: "orderId",
              foreignField: "_id",
              as: "order",
            },
          },
          {
            $project: {
              rating: 1,
              comment: 1,
              createdAt: 1,
              listingTitle: { $first: "$order.listingTitle" },
            },
          },
        ])
        .toArray(),
      usersCollection
        .aggregate<{ count: number }>([
          { $match: { _id: buyerId } },
          { $project: { count: { $size: { $ifNull: ["$wishlist", []] } } } },
        ])
        .toArray(),
    ]);

  return {
    totals,
    wishlistCount: wishlist[0]?.count ?? 0,
    monthlySpent,
    recentOrders,
    recentReviews,
  };
};

export const loadSellerOverview = async (userId: string) => {
  const sellerId = new ObjectId(userId);
  const [totals, listings, monthlyOrders, monthlyRevenue, recentOrders] =
    await Promise.all([
      loadOrderTotals({ sellerId }),
      loadListingCounts({ sellerId }),
      loadMonthly(ordersCollection, { sellerId }),
      loadMonthly(ordersCollection, { sellerId, paymentStatus: "paid" }, "$amount"),
      loadRecentOrders({ sellerId }),
    ]);

  return { totals, listings, monthlyOrders, monthlyRevenue, recentOrders };
};

export const loadAdminOverview = async () => {
  const [
    totals,
    listings,
    users,
    monthlyListings,
    monthlyOrders,
    monthlyRevenue,
    popularCategories,
    monthlyApprovals,
  ] = await Promise.all([
    loadOrderTotals({}),
    loadListingCounts({}),
    usersCollection
      .aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            // A buyer who applied to sell stays a "user" until approved.
            sellersPending: sumIf({ $eq: ["$sellerStatus", "pending"] }),
            sellersApproved: sumIf({ $eq: ["$sellerStatus", "approved"] }),
            sellersRejected: sumIf({ $eq: ["$sellerStatus", "rejected"] }),
          },
        },
        { $project: { _id: 0 } },
      ])
      .toArray(),
    loadMonthly(listingsCollection, COUNTED),
    loadMonthly(ordersCollection, {}),
    loadMonthly(ordersCollection, { paymentStatus: "paid" }, "$amount"),
    listingsCollection
      .aggregate<ChartPoint>([
        { $match: COUNTED },
        { $group: { _id: "$categoryId", value: { $sum: 1 } } },
        {
          $lookup: {
            from: "categories",
            localField: "_id",
            foreignField: "_id",
            as: "category",
          },
        },
        {
          $project: {
            _id: 0,
            value: 1,
            label: { $ifNull: [{ $first: "$category.name" }, "Other"] },
          },
        },
        { $sort: { value: -1, label: 1 } },
        { $limit: 5 },
      ])
      .toArray(),
    loadMonthly(usersCollection, {}, 1, "sellerApprovedAt"),
  ]);

  return {
    totals,
    listings,
    users: users[0],
    monthlyListings,
    monthlyOrders,
    monthlyRevenue,
    popularCategories,
    monthlyApprovals,
  };
};
