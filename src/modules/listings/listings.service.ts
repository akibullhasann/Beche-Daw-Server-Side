import { ObjectId, type Filter, type Sort } from "mongodb";
import { categoriesCollection } from "../categories/categories.model.ts";
import { usersCollection } from "../users/users.model.ts";
import {
  listingsCollection,
  type CreateListingInput,
  type ListingDocument,
  type ListingSort,
  type ListListingsQuery,
} from "./listings.model.ts";

export const loadListings = async (): Promise<ListingDocument[]> => {
  const cursor = listingsCollection.find({ status: { $in: ["approved", "active"] } });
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
  const { search, category, condition, location } = query;
  const { minPrice = 0, maxPrice = Infinity } = query;
  const { sort = "newest", limit = 12 } = query;

  const filter: Filter<ListingDocument> = {
    status: { $in: ["approved", "active"] },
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
    { _id: new ObjectId(id), status: { $in: ["approved", "active"] } },
    { $inc: { views: 1 } },
    { returnDocument: "after" }
  );
  if (!listing) return null;

  // Only public seller fields, never email, phone or address.
  const seller = await usersCollection.findOne(
    { _id: listing.sellerId },
    { projection: { _id: 0, name: 1, profileImage: 1, sellerStatus: 1 } }
  );
  const category = await categoriesCollection.findOne({
    _id: listing.categoryId,
  });

  return { ...listing, seller, categoryName: category?.name };
};

// Load only the logged-in seller's own listings (newest first).
export const loadSellerListings = async (
  sellerId: string
): Promise<ListingDocument[]> => {
  if (!ObjectId.isValid(sellerId)) return [];

  return listingsCollection
    .find({ sellerId: new ObjectId(sellerId) })
    .sort({ createdAt: -1 })
    .toArray();
};

// Admin: every listing with its seller's name (newest first).
export const loadAdminListings = async () =>
  listingsCollection
    .aggregate([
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

// Admin: approve or reject. Sold listings cannot be changed.
export const setListingStatus = async (
  id: string,
  status: "approved" | "rejected"
) => {
  if (!ObjectId.isValid(id)) return null;

  return listingsCollection.findOneAndUpdate(
    { _id: new ObjectId(id), status: { $ne: "sold" } },
    {
      $set: {
        status,
        updatedAt: new Date(),
        ...(status === "rejected" && { isFeatured: false }),
      },
    },
    { returnDocument: "after" }
  );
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

// Saves one listing document to MongoDB.
export const createListing = async (
  input: CreateListingInput & { sellerId: string }
) => {
  const now = new Date();

  // 1) Build the document we want to store.
  const doc = {
    title: input.title.trim(),
    description: input.description.trim(),
    images: input.images,
    price: Number(input.price),
    categoryId: new ObjectId(input.categoryId), // string -> MongoDB ObjectId
    condition: input.condition,
    location: input.location.trim(),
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