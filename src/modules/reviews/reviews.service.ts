import { MongoServerError, ObjectId } from "mongodb";
import { ordersCollection } from "../orders/orders.model.ts";
import { reviewsCollection, type ReviewDocument } from "./reviews.model.ts";

const MAX_COMMENT_LENGTH = 1000;

// Load only the reviews the logged-in user wrote (newest first), without removed ones.
export const loadMyReviews = async (
  reviewerId: string
): Promise<ReviewDocument[]> => {
  if (!ObjectId.isValid(reviewerId)) return [];

  return reviewsCollection
    .find({ reviewerId: new ObjectId(reviewerId), isRemoved: { $ne: true } })
    .sort({ createdAt: -1 })
    .toArray();
};

// Public: the 3 newest good reviews with a comment, for the home page.
// Only the reviewer's first name is sent, no other user data.
export const loadTestimonials = async () =>
  reviewsCollection
    .aggregate([
      {
        $match: {
          rating: { $gte: 4 },
          comment: { $ne: "" },
          isRemoved: { $ne: true },
        },
      },
      { $sort: { createdAt: -1 } },
      { $limit: 3 },
      {
        $lookup: {
          from: "users",
          localField: "reviewerId",
          foreignField: "_id",
          as: "reviewer",
        },
      },
      {
        $project: {
          rating: 1,
          comment: 1,
          reviewerName: {
            $first: { $split: [{ $first: "$reviewer.name" }, " "] },
          },
        },
      },
    ])
    .toArray();

// Public: a seller's average rating and how many reviews they have.
// Returns null when the seller has no reviews yet.
export const loadSellerRating = async (sellerId: ObjectId) => {
  const [rating] = await reviewsCollection
    .aggregate<{ average: number; count: number }>([
      { $match: { sellerId, isRemoved: { $ne: true } } },
      {
        $group: {
          _id: null,
          average: { $avg: "$rating" },
          count: { $sum: 1 },
        },
      },
      { $project: { _id: 0, average: { $round: ["$average", 1] }, count: 1 } },
    ])
    .toArray();
  return rating ?? null;
};

// Admin: every review from every buyer (newest first).
export const loadAllReviews = async (): Promise<ReviewDocument[]> =>
  reviewsCollection.find().sort({ createdAt: -1 }).toArray();

// Admin hides a bad review. The record stays, so the buyer can't review that order again.
export const hideReview = async (reviewId: string): Promise<boolean> => {
  if (!ObjectId.isValid(reviewId)) return false;

  const result = await reviewsCollection.updateOne(
    { _id: new ObjectId(reviewId) },
    { $set: { isRemoved: true } }
  );
  return result.matchedCount === 1;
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
