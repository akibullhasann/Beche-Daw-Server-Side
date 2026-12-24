import { MongoServerError, ObjectId } from "mongodb";
import { ordersCollection } from "../orders/orders.model.ts";
import { reviewsCollection, type ReviewDocument } from "./reviews.model.ts";

const MAX_COMMENT_LENGTH = 1000;

// Load only the reviews the logged-in user wrote (newest first).
export const loadMyReviews = async (
  reviewerId: string
): Promise<ReviewDocument[]> => {
  if (!ObjectId.isValid(reviewerId)) return [];

  return reviewsCollection
    .find({ reviewerId: new ObjectId(reviewerId) })
    .sort({ createdAt: -1 })
    .toArray();
};

export type CreateReviewResult =
  | { ok: true; review: ReviewDocument }
  | { ok: false; status: 400 | 404 | 409 | 422; error: string };

// Buyer reviews their own delivered order, once. The comment is optional.
export const createReview = async (
  reviewerId: string,
  input: { orderId?: unknown; rating?: unknown; comment?: unknown }
): Promise<CreateReviewResult> => {
  const { orderId, rating, comment = "" } = input;

  if (
    !ObjectId.isValid(reviewerId) ||
    typeof orderId !== "string" ||
    !ObjectId.isValid(orderId)
  ) {
    return { ok: false, status: 400, error: "Invalid order id." };
  }
  if (
    typeof rating !== "number" ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5
  ) {
    return { ok: false, status: 400, error: "Choose a rating from 1 to 5." };
  }
  if (typeof comment !== "string" || comment.length > MAX_COMMENT_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer.`,
    };
  }

  const order = await ordersCollection.findOne({
    _id: new ObjectId(orderId),
    buyerId: new ObjectId(reviewerId),
  });
  if (!order) {
    return { ok: false, status: 404, error: "Order not found." };
  }
  if (order.orderStatus !== "delivered") {
    return {
      ok: false,
      status: 422,
      error: "Only delivered orders can be reviewed.",
    };
  }

  const review: ReviewDocument = {
    _id: new ObjectId(),
    orderId: order._id,
    reviewerId: order.buyerId,
    sellerId: order.sellerId,
    listingId: order.listingId,
    rating,
    comment: comment.trim(),
    createdAt: new Date(),
  };

  // The unique index makes MongoDB itself refuse a second review for an order.
  await reviewsCollection.createIndex({ orderId: 1 }, { unique: true });
  try {
    await reviewsCollection.insertOne(review);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return {
        ok: false,
        status: 409,
        error: "You already reviewed this order.",
      };
    }
    throw error;
  }

  return { ok: true, review };
};
