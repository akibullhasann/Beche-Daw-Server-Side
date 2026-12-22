import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

/** Shape stored in the MongoDB `payments` collection. */
export interface PaymentDocument {
  _id: ObjectId;
  orderId: ObjectId;
  transactionId: string;
  amount: number;
  currency: string;
  method: string;
  status: PaymentStatus;
  gatewayResponse?: Record<string, unknown>;
  createdAt: Date;
}

/** Basic input for creating a payment record. */
export interface CreatePaymentInput {
  orderId: string;
  transactionId: string;
  amount: number;
  currency: string;
  method: string;
  status?: PaymentStatus;
}



export const paymentsCollection =  db.collection<PaymentDocument>("payments");