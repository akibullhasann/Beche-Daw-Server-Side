import { ObjectId } from "mongodb";
import { listingsCollection } from "../listings/listings.model.ts";
import { paymentsCollection } from "../payments/payments.model.ts";
import { reviewsCollection } from "../reviews/reviews.model.ts";
import { usersCollection } from "../users/users.model.ts";
import {
  notificationsCollection,
  ordersCollection,
  type OrderDocument,
  type OrderNotificationDocument,
} from "./orders.model.ts";

// Load only the logged-in user's placed orders (newest first), marking reviewed ones.
export const loadBuyerOrders = async (
  buyerId: string
): Promise<(OrderDocument & { reviewed: boolean })[]> => {
  if (!ObjectId.isValid(buyerId)) return [];

  const [orders, reviews] = await Promise.all([
    ordersCollection
      .find({ buyerId: new ObjectId(buyerId) })
      .sort({ createdAt: -1 })
      .toArray(),
    reviewsCollection.find({ reviewerId: new ObjectId(buyerId) }).toArray(),
  ]);
  const reviewedIds = new Set(reviews.map((review) => String(review.orderId)));

  return orders.map((order) => ({
    ...order,
    reviewed: reviewedIds.has(String(order._id)),
  }));
};

// Load only the logged-in seller's received orders (newest first).
export const loadSellerSales = async (
  sellerId: string
): Promise<OrderDocument[]> => {
  if (!ObjectId.isValid(sellerId)) return [];

  return ordersCollection
    .find({ sellerId: new ObjectId(sellerId) })
    .sort({ createdAt: -1 })
    .toArray();
};

// Admin: every order from every buyer and seller (newest first).
export const loadAllOrders = async (): Promise<OrderDocument[]> =>
  ordersCollection.find().sort({ createdAt: -1 }).toArray();

// One order of this buyer, with everything the order details page shows.
export const loadBuyerOrder = async (buyerId: string, orderId: string) => {
  if (!ObjectId.isValid(orderId)) return null;

  const order = await ordersCollection.findOne({
    _id: new ObjectId(orderId),
    buyerId: new ObjectId(buyerId),
  });
  if (!order) return null;

  const [listing, seller, payment, review] = await Promise.all([
    listingsCollection.findOne(
      { _id: order.listingId },
      { projection: { _id: 0, images: 1, description: 1, condition: 1 } }
    ),
    // Only public seller fields, never email, phone or address.
    usersCollection.findOne(
      { _id: order.sellerId },
      { projection: { _id: 0, profileImage: 1, businessName: 1 } }
    ),
    paymentsCollection.findOne(
      { orderId: order._id },
      { projection: { _id: 0, transactionId: 1, method: 1 } }
    ),
    reviewsCollection.findOne({ orderId: order._id }),
  ]);
  return { ...order, listing, seller, payment, reviewed: review !== null };
};

export type RefundResult =
  | { ok: true; order: OrderDocument }
  | { ok: false; status: 400 | 404 | 409 | 422 | 502; error: string };

const MAX_REASON_LENGTH = 300;

// Buyer asks for the money back, once per paid order. An admin decides.
export const requestRefund = async (
  buyerId: string,
  orderId: string,
  reason: unknown
): Promise<RefundResult> => {
  if (!ObjectId.isValid(orderId)) {
    return { ok: false, status: 400, error: "Invalid order id." };
  }
  const text = typeof reason === "string" ? reason.trim() : "";
  if (!text || text.length > MAX_REASON_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Write a reason of ${MAX_REASON_LENGTH} characters or fewer.`,
    };
  }

  const order = await ordersCollection.findOneAndUpdate(
    {
      _id: new ObjectId(orderId),
      buyerId: new ObjectId(buyerId),
      paymentStatus: "paid",
      refundStatus: { $exists: false },
    },
    {
      $set: {
        refundStatus: "requested",
        refundReason: text,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );
  if (!order) {
    return {
      ok: false,
      status: 422,
      error: "You can ask for a refund once, and only for a paid order.",
    };
  }

  await createNotification({
    userId: order.sellerId,
    orderId: order._id,
    type: "refund_update",
    title: "Refund requested",
    message: `The buyer asked for a refund for ${order.listingTitle}. Do not ship it until an admin decides.`,
  });
  return { ok: true, order };
};

// Admin says no to a refund request. The order goes on as before.
export const declineRefund = async (orderId: string): Promise<RefundResult> => {
  const order = ObjectId.isValid(orderId)
    ? await ordersCollection.findOneAndUpdate(
        {
          _id: new ObjectId(orderId),
          paymentStatus: "paid",
          refundStatus: "requested",
        },
        { $set: { refundStatus: "declined", updatedAt: new Date() } },
        { returnDocument: "after" }
      )
    : null;
  if (!order) {
    return {
      ok: false,
      status: 404,
      error: "No open refund request was found for this order.",
    };
  }

  for (const userId of [order.buyerId, order.sellerId]) {
    await createNotification({
      userId,
      orderId: order._id,
      type: "refund_update",
      title: "Refund declined",
      message: `An admin declined the refund for ${order.listingTitle}.`,
    });
  }
  return { ok: true, order };
};

// Load only the logged-in user's latest notifications (newest first).
export const loadNotifications = async (
  userId: string
): Promise<OrderNotificationDocument[]> => {
  if (!ObjectId.isValid(userId)) return [];

  return notificationsCollection
    .find({ userId: new ObjectId(userId) })
    .sort({ createdAt: -1 })
    .limit(5)
    .toArray();
};

// Saves one notification. A problem here must not fail the action that caused it.
export const createNotification = async (
  notification: Pick<
    OrderNotificationDocument,
    "userId" | "orderId" | "type" | "title" | "message"
  >
) => {
  try {
    await notificationsCollection.insertOne({
      _id: new ObjectId(),
      ...notification,
      createdAt: new Date(),
      read: false,
    });
  } catch (error) {
    console.error("Could not save notification", error);
  }
};

export type ShipResult =
  | { ok: true; order: OrderDocument }
  | { ok: false; status: 400 | 404 | 422; error: string };

// Seller marks their own paid/confirmed order as shipped (spec 7.6).
export const markOrderShipped = async (
  sellerId: string,
  orderId: string
): Promise<ShipResult> => {
  if (!ObjectId.isValid(sellerId) || !ObjectId.isValid(orderId)) {
    return { ok: false, status: 400, error: "Invalid order id." };
  }

  const filter = {
    _id: new ObjectId(orderId),
    sellerId: new ObjectId(sellerId),
  };

  const order = await ordersCollection.findOne(filter);
  if (!order) {
    return { ok: false, status: 404, error: "Order not found." };
  }

  if (order.paymentStatus !== "paid" || order.orderStatus !== "confirmed") {
    return {
      ok: false,
      status: 422,
      error: "Only paid, confirmed orders can be marked as shipped.",
    };
  }

  if (order.refundStatus === "requested") {
    return {
      ok: false,
      status: 422,
      error: "The buyer asked for a refund. Wait until an admin decides.",
    };
  }

  const now = new Date();
  const updated = await ordersCollection.findOneAndUpdate(
    {
      ...filter,
      paymentStatus: "paid",
      orderStatus: "confirmed",
      refundStatus: { $ne: "requested" },
    },
    { $set: { orderStatus: "shipped", shippedAt: now, updatedAt: now } },
    { returnDocument: "after" }
  );

  if (!updated) {
    return {
      ok: false,
      status: 422,
      error: "Order status changed; please refresh and try again.",
    };
  }

  return { ok: true, order: updated };
};

export type DeliverResult =
  | { ok: true; order: OrderDocument }
  | { ok: false; status: 400 | 404 | 422; error: string };

// The buyer or the seller of a shipped order marks it as delivered.
export const markOrderDelivered = async (
  userId: string,
  orderId: string
): Promise<DeliverResult> => {
  if (!ObjectId.isValid(userId) || !ObjectId.isValid(orderId)) {
    return { ok: false, status: 400, error: "Invalid order id." };
  }

  const user = new ObjectId(userId);
  const filter = {
    _id: new ObjectId(orderId),
    $or: [{ buyerId: user }, { sellerId: user }],
  };

  const existing = await ordersCollection.findOne(filter);
  if (!existing) {
    return { ok: false, status: 404, error: "Order not found." };
  }
  if (existing.orderStatus !== "shipped") {
    return {
      ok: false,
      status: 422,
      error: "Only shipped orders can be marked as delivered.",
    };
  }

  const now = new Date();
  const updated = await ordersCollection.findOneAndUpdate(
    { ...filter, orderStatus: "shipped" },
    {
      $set: {
        orderStatus: "delivered",
        deliveredAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    return {
      ok: false,
      status: 422,
      error: "Order status changed; please refresh and try again.",
    };
  }

  // In-app notification records for both parties (no email/push provider configured).
  const orderRef = `#${String(updated._id).slice(-6).toUpperCase()}`;
  const bySeller = updated.sellerId.equals(user);
  const notifications: OrderNotificationDocument[] = [
    {
      _id: new ObjectId(),
      userId: updated.buyerId,
      orderId: updated._id,
      type: "order_delivered",
      title: "Order delivered",
      message: bySeller
        ? `The seller marked ${orderRef} as delivered.`
        : `You confirmed delivery of ${orderRef}.`,
      createdAt: now,
      read: false,
    },
    {
      _id: new ObjectId(),
      userId: updated.sellerId,
      orderId: updated._id,
      type: "order_delivered",
      title: bySeller ? "Order delivered" : "Buyer confirmed delivery",
      message: bySeller
        ? `You marked ${orderRef} as delivered.`
        : `The buyer confirmed delivery of ${orderRef}.`,
      createdAt: now,
      read: false,
    },
  ];
  try {
    await notificationsCollection.insertMany(notifications);
  } catch (error) {
    // The order is already delivered, so a notification problem must not fail the request.
    console.error("Could not save delivery notifications", error);
  }

  return { ok: true, order: updated };
};
