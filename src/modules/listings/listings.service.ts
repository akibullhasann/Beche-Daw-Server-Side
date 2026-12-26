import { ObjectId, type Filter, type Sort } from "mongodb";
import { categoriesCollection } from "../categories/categories.model.ts";
import { ordersCollection } from "../orders/orders.model.ts";
import { createNotification } from "../orders/orders.service.ts";
import { loadSellerRating } from "../reviews/reviews.service.ts";
import { usersCollection } from "../users/users.model.ts";
import {
  listingsCollection,
  type CreateListingInput,
  type ListingDocument,
  type ListingSort,
  type ListListingsQuery,
} from "./listings.model.ts";

// Listings buyers can see: approved, and the seller is not banned or suspended.
// The listing itself does not change, so it comes back when the seller is unblocked.
export const liveFilter = async (): Promise<Filter<ListingDocument>> => {
  const blockedSellers = await usersCollection
    .find({ $or: [{ isBanned: true }, { sellerStatus: "suspended" }] })
    .project({ _id: 1 })
    .toArray();
  return {
    status: { $in: ["approved", "active"] },
    sellerId: { $nin: blockedSellers.map((seller) => seller._id) },
  };
};

export const loadListings = async (): Promise<ListingDocument[]> => {
  const cursor = listingsCollection.find(await liveFilter());
  return cursor.toArray();
};

// _id keeps the order fixed when two listings have the same price, date or views.
const SORTS: Record<ListingSort, Sort> = {
  newest: { createdAt: -1, _id: -1 },
  price_asc: { price: 1, _id: -1 },
  price_desc: { price: -1, _id: -1 },
  popular: { views: -1, _id: -1 },
};

// Matches the words in any letter case. Symbols like "+" are read as plain text.
const contains = (text: string) => ({
  $regex: text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  $options: "i",
});

// Public: search, filter, sort and pages, all done by MongoDB.
export const searchListings = async (query: ListListingsQuery) => {
  const { search, category, condition, location, isFeatured } = query;
  const { minPrice = 0, maxPrice = Infinity } = query;
  const { sort = "newest", limit = 12 } = query;

  const filter: Filter<ListingDocument> = {
    ...(await liveFilter()),
    price: { $gte: minPrice, $lte: maxPrice },
  };
  if (search) {
    filter.$or = [
      { title: contains(search) },
      { description: contains(search) },
    ];
  }
  if (category) filter.categoryId = new ObjectId(category);
  if (condition) filter.condition = condition;
  if (location) filter.location = contains(location);
  if (isFeatured) filter.isFeatured = true;

  const total = await listingsCollection.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(query.page ?? 1, totalPages); // never past the last page

  const listings = await listingsCollection
    .find(filter)
    .sort(SORTS[sort])
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  return { listings, meta: { page, limit, total, totalPages } };
};

// Public: one live listing for the details page. Every call adds 1 view.
export const loadListingById = async (id: string) => {
  if (!ObjectId.isValid(id)) return null;

  const listing = await listingsCollection.findOneAndUpdate(
    { ...(await liveFilter()), _id: new ObjectId(id) },
    { $inc: { views: 1 } },
    { returnDocument: "after" }
  );
  if (!listing) return null;

  // Only public seller fields, never email, phone or address.
  const seller = await usersCollection.findOne(
    { _id: listing.sellerId },
    {
      projection: {
        _id: 0,
        name: 1,
        profileImage: 1,
        sellerStatus: 1,
        businessName: 1,
        businessDescription: 1,
      },
    }
  );
  const sellerRating = await loadSellerRating(listing.sellerId);
  const category = await categoriesCollection.findOne({
    _id: listing.categoryId,
  });

  return { ...listing, seller, sellerRating, categoryName: category?.name };
};

// Load only the logged-in seller's own listings with the category name (newest first).
export const loadSellerListings = async (sellerId: string) => {
  if (!ObjectId.isValid(sellerId)) return [];

  return listingsCollection
    .aggregate([
      {
        $match: {
          sellerId: new ObjectId(sellerId),
          status: { $ne: "deleted" },
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "categories",
          localField: "categoryId",
          foreignField: "_id",
          as: "category",
        },
      },
      { $set: { categoryName: { $first: "$category.name" } } },
      { $unset: "category" },
    ])
    .toArray();
};

// Admin: every listing with its seller's name (newest first).
export const loadAdminListings = async () =>
  listingsCollection
    .aggregate([
      { $match: { status: { $ne: "deleted" } } },
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "users",
          localField: "sellerId",
          foreignField: "_id",
          as: "seller",
        },
      },
      { $set: { sellerName: { $first: "$seller.name" } } },
      { $unset: "seller" }, // never send the seller's private fields
    ])
    .toArray();

// Admin: approve or reject. Sold and deleted listings cannot be changed.
export const setListingStatus = async (
  id: string,
  status: "approved" | "rejected"
) => {
  if (!ObjectId.isValid(id)) return null;

  const changes = {
    status,
    updatedAt: new Date(),
    ...(status === "rejected" && { isFeatured: false }),
  };
  const before = await listingsCollection.findOneAndUpdate(
    { _id: new ObjectId(id), status: { $nin: ["sold", "deleted"] } },
    { $set: changes },
    { returnDocument: "before" }
  );
  if (!before) return null;

  // Clicking the same button twice does not notify the seller twice.
  if (before.status !== status) {
    await createNotification({
      userId: before.sellerId,
      type: "listing_reviewed",
      title: `Listing ${status}`,
      message: `An admin ${status} your listing "${before.title}".`,
    });
  }
  return { ...before, ...changes };
};

// Admin: only live listings can be featured.
export const setListingFeatured = async (id: string, isFeatured: boolean) => {
  if (!ObjectId.isValid(id)) return null;

  return listingsCollection.findOneAndUpdate(
    { _id: new ObjectId(id), status: { $in: ["approved", "active"] } },
    { $set: { isFeatured, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
};

// The fields a seller fills in. Used by create and edit.
const toListingFields = (input: CreateListingInput) => ({
  title: input.title.trim(),
  description: input.description.trim(),
  images: input.images,
  price: Number(input.price),
  categoryId: new ObjectId(input.categoryId), // string -> MongoDB ObjectId
  condition: input.condition,
  location: input.location.trim(),
});

// Saves one listing document to MongoDB.
export const createListing = async (
  input: CreateListingInput & { sellerId: string }
) => {
  const now = new Date();

  // 1) Build the document we want to store.
  const doc = {
    ...toListingFields(input),
    sellerId: new ObjectId(input.sellerId),     // string -> MongoDB ObjectId
    status: "pending" as const, // new listings wait for admin approval
    isFeatured: false,
    views: 0,
    createdAt: now,
    updatedAt: now,
  };

  // 2) Insert into the "listings" collection.
  const result = await listingsCollection.insertOne(doc as ListingDocument);

  // 3) Return the saved document (including MongoDB _id).
  return {
    ...doc,
    _id: result.insertedId,
  };
};

// True when a buyer paid for this listing, or may be paying right now.
// The Stripe page is open for 31 minutes, so an unpaid order counts for 1 hour.
const hasOpenOrder = async (listingId: ObjectId) => {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const order = await ordersCollection.findOne({
    listingId,
    $or: [
      { paymentStatus: "paid" },
      { paymentStatus: "pending", createdAt: { $gt: oneHourAgo } },
    ],
  });
  return order !== null;
};

// Changes a listing only if this seller owns it and nobody is buying it.
const changeOwnListing = async (
  id: string,
  sellerId: string,
  changes: Partial<ListingDocument>
) => {
  if (!ObjectId.isValid(id)) return "not-found";

  const _id = new ObjectId(id);
  const owner = new ObjectId(sellerId);
  const listing = await listingsCollection.findOne({
    _id,
    sellerId: owner,
    status: { $ne: "deleted" },
  });
  if (!listing) return "not-found";
  if (listing.status === "sold" || (await hasOpenOrder(_id))) return "locked";

  // The status is checked again here, in case it was sold a moment ago.
  const updated = await listingsCollection.findOneAndUpdate(
    { _id, sellerId: owner, status: { $nin: ["sold", "deleted"] } },
    { $set: { ...changes, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  return updated ?? "locked";
};

// Seller: save the edit form. An admin must approve the listing again.
export const updateListing = (
  id: string,
  sellerId: string,
  input: CreateListingInput
) =>
  changeOwnListing(id, sellerId, {
    ...toListingFields(input),
    status: "pending",
  });

// Seller: hide the listing. The record stays, because orders and reviews use its id.
export const deleteListing = (id: string, sellerId: string) =>
  changeOwnListing(id, sellerId, { status: "deleted" });
