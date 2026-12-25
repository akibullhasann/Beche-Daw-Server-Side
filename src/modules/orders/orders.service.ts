import { ObjectId } from "mongodb";
import { paymentsCollection } from "../payments/payments.model.ts";
import { reviewsCollection } from "../reviews/reviews.model.ts";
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

// Admin marks a paid order as refunded. Only saved statuses change; no money is sent.
export const markOrderRefunded = async (
  orderId: string
): Promise<OrderDocument | null> => {
  if (!ObjectId.isValid(orderId)) return null;

  const paidOrder = { _id: new ObjectId(orderId), paymentStatus: "paid" as const };
  if (!(await ordersCollection.findOne(paidOrder))) return null;

  // Payment first: if this step fails, the order is still "paid" and can be retried.
  await paymentsCollection.updateMany(
    { orderId: paidOrder._id, status: "paid" },
    { $set: { status: "refunded" } }
  );
  return ordersCollection.findOneAndUpdate(
    paidOrder,
    {
      $set: {
        orderStatus: "refunded",
        paymentStatus: "refunded",
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );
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

  const now = new Date();
  const updated = await ordersCollection.findOneAndUpdate(
    { ...filter, paymentStatus: "paid", orderStatus: "confirmed" },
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

// Buyer confirms delivery of their own shipped order (Q26 resolved: buyer marks delivered).
export const markOrderDelivered = async (
  buyerId: string,
  orderId: string
): Promise<DeliverResult> => {
  if (!ObjectId.isValid(buyerId) || !ObjectId.isValid(orderId)) {
    return { ok: false, status: 400, error: "Invalid order id." };
  }

  const filter = {
    _id: new ObjectId(orderId),
    buyerId: new ObjectId(buyerId),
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
  const notifications: OrderNotificationDocument[] = [
    {
      _id: new ObjectId(),
      userId: updated.buyerId,
      orderId: updated._id,
      type: "order_delivered",
      title: "Order delivered",
      message: `You confirmed delivery of ${orderRef}.`,
      createdAt: now,
      read: false,
    },
    {
      _id: new ObjectId(),
      userId: updated.sellerId,
      orderId: updated._id,
      type: "order_delivered",
      title: "Buyer confirmed delivery",
      message: `The buyer confirmed delivery of ${orderRef}.`,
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
