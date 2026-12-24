import { ObjectId } from "mongodb";
import {
  ordersCollection,
  type OrderDocument,
} from "./orders.model.ts";

// Load only the logged-in user's placed orders (newest first).
export const loadBuyerOrders = async (
  buyerId: string
): Promise<OrderDocument[]> => {
  if (!ObjectId.isValid(buyerId)) return [];

  return ordersCollection
    .find({ buyerId: new ObjectId(buyerId) })
    .sort({ createdAt: -1 })
    .toArray();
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

  const updated = await ordersCollection.findOneAndUpdate(
    { ...filter, paymentStatus: "paid", orderStatus: "confirmed" },
    { $set: { orderStatus: "shipped", updatedAt: new Date() } },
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
