import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

/** Shape stored in the MongoDB `sellerApplications` collection. */
export interface SellerApplicationDocument {
  _id: ObjectId;
  userId: ObjectId;
  businessName: string;
  businessDescription: string;
  nidOrDocument: string | null;
  status: "pending" | "approved" | "rejected";
  reviewedBy: ObjectId | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

export const sellerApplicationsCollection =
  db.collection<SellerApplicationDocument>("sellerApplications");
