import { ObjectId } from "mongodb";
import {
  listingsCollection,
  type CreateListingInput,
  type ListingDocument,
} from "./listings.model.ts";

export const loadListings = async (): Promise<ListingDocument[]> => {
  const cursor = listingsCollection.find({ status: { $in: ["approved", "active"] } });
  return cursor.toArray();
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