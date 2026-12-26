import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type ListingCondition = "new" | "like-new" | "used" | "refurbished";

/**
 * Open decision: "approved" vs "active" as the public-visible state.
 * Both are kept until you confirm which one is canonical.
 */
export type ListingStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "sold"
  | "active"
  | "deleted"; // hidden by its seller, the record stays

/** Shape stored in the MongoDB `listings` collection. */
export interface ListingDocument {
  _id: ObjectId;
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: ObjectId;
  condition: ListingCondition;
  location: string;
  sellerId: ObjectId;
  status: ListingStatus;
  isFeatured: boolean;
  views: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Body accepted from the client when creating a listing. */
export interface CreateListingInput {
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: string; // converted to ObjectId in the service layer
  condition: ListingCondition;
  location: string;
  // sellerId is intentionally absent: it comes from the logged-in user.
  // status is intentionally absent: the service sets it to "pending".
}

/** Body accepted when a seller edits their own listing. */
export interface UpdateListingInput {
  title?: string;
  description?: string;
  images?: string[];
  price?: number;
  categoryId?: string;
  condition?: ListingCondition;
  location?: string;
  // status / isFeatured are admin-only, handled by separate endpoints.
}

export type ListingSort =
  | "newest"
  | "price_asc"
  | "price_desc"
  | "popular";

/** Query params for public browse/search. */
export interface ListListingsQuery {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: ListingCondition;
  location?: string;
  isFeatured?: boolean;
  sort?: ListingSort;
  page?: number;
  limit?: number;
}

/** Admin query adds moderation filters. */
export interface AdminListListingsQuery extends ListListingsQuery {
  sellerId?: string;
  status?: ListingStatus;
}

/** Safe shape for cards/responses (no internal fields). */
export interface ListingSummary {
  id: string;
  title: string;
  price: number;
  condition: ListingCondition;
  location: string;
  coverImage?: string;
}


export const listingsCollection = db.collection<ListingDocument>('listings')