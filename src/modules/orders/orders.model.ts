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
  /** Set when the buyer asks for a refund. "declined" means an admin said no. */
  refundStatus?: "requested" | "declined";
  refundReason?: string;
  shippedAt?: Date;
  deliveredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

/** In-app notifications shown on the dashboard. */
export interface OrderNotificationDocument {
  _id: ObjectId;
  userId: ObjectId;
  orderId?: ObjectId; // only for order and payment notifications
  type:
    | "order_delivered"
    | "new_order"
    | "payment_success"
    | "refund_update"
    | "listing_reviewed"
    | "seller_reviewed";
  title: string;
  message: string;
  createdAt: Date;
  read: boolean;
}

export const ordersCollection = db.collection<OrderDocument>("orders");
export const notificationsCollection =
  db.collection<OrderNotificationDocument>("notifications");
