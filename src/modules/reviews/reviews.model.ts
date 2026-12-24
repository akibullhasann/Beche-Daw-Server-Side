import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

/** Shape stored in the MongoDB `reviews` collection. */
export interface ReviewDocument {
  _id: ObjectId;
  orderId: ObjectId;
  reviewerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  rating: number;
  comment: string;
  createdAt: Date;
}

export const reviewsCollection = db.collection<ReviewDocument>("reviews");
