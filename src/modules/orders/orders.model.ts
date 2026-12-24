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

/** Shape stored in the MongoDB `orders` collection. */
export interface OrderDocument {
  _id: ObjectId;
  listingId: ObjectId;
  sellerId: ObjectId;
  buyerId: ObjectId;
  listingTitle: string;
  buyerName?: string;
  buyerLocation?: string;
  sellerName?: string;
  sellerLocation?: string;
  amount: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: Date;
  updatedAt: Date;
}

export const ordersCollection = db.collection<OrderDocument>("orders");
