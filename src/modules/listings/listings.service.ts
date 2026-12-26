import { ObjectId } from "mongodb";
import { categoriesCollection } from "../categories/categories.model.ts";
import { usersCollection } from "../users/users.model.ts";
import {
  listingsCollection,
  type CreateListingInput,
  type ListingDocument,
} from "./listings.model.ts";

export const loadListings = async (): Promise<ListingDocument[]> => {
  const cursor = listingsCollection.find({ status: { $in: ["approved", "active"] } });
  return cursor.toArray();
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