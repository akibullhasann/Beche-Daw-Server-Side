import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

/** Where to send the item. The buyer types it on the Stripe page. */
export interface ShippingAddress {
  fullName: string;
  line1: string;
  line2: string;
  city: string;
  postalCode: string;
  country: string;
}

/** Shape stored in the MongoDB `orders` collection. */
export interface OrderDocument {
  _id: ObjectId;
  listingId: ObjectId;
  sellerId: ObjectId;
  buyerId: ObjectId;
  listingTitle: string;
  buyerName?: string;
  buyerLocation?: string;
  shippingAddress?: ShippingAddress;
  sellerName?: string;
  sellerLocation?: string;
  amount: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  shippedAt?: Date;
  deliveredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/** In-app notifications created when an order status changes. */
export interface OrderNotificationDocument {
  _id: ObjectId;
  userId: ObjectId;
  orderId: ObjectId;
  type: "order_delivered";
  title: string;
  message: string;
  createdAt: Date;
  read: boolean;
}

export const ordersCollection = db.collection<OrderDocument>("orders");
export const notificationsCollection =
  db.collection<OrderNotificationDocument>("notifications");
