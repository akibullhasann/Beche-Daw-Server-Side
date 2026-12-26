import { ObjectId } from "mongodb";
import { listingsCollection } from "../listings/listings.model.ts";
import { liveFilter } from "../listings/listings.service.ts";
import {
  categoriesCollection,
  type CategoryDocument,
  type CategoryInput,
} from "./categories.model.ts";

// Admin: every category with how many listings use it (newest first).
export const loadAdminCategories = async () =>
  categoriesCollection
    .aggregate([
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: "listings",
          localField: "_id",
          foreignField: "categoryId",
          pipeline: [{ $project: { _id: 1 } }],
          as: "listings",
        },
      },
      { $set: { listingCount: { $size: "$listings" } } },
      { $unset: "listings" },
    ])
    .toArray();

// Public: active categories with how many live listings they have (most first).
export const loadActiveCategories = async () =>
  categoriesCollection
    .aggregate([
      { $match: { isActive: true } },
      {
        $lookup: {
          from: "listings",
          localField: "_id",
          foreignField: "categoryId",
          pipeline: [
            { $match: await liveFilter() },
            { $project: { _id: 1 } },
          ],
          as: "listings",
        },
      },
      { $set: { listingCount: { $size: "$listings" } } },
      { $unset: "listings" },
      { $sort: { listingCount: -1, name: 1 } },
    ])
    .toArray();

// True when sellers can list items in this category.
export const isActiveCategory = async (id: string) =>
  ObjectId.isValid(id) &&
  (await categoriesCollection.findOne({
    _id: new ObjectId(id),
    isActive: true,
  })) !== null;

// True when another category has this name. Strength 2 ignores capital letters.
const nameTaken = async (name: string, exceptId?: ObjectId) =>
  (await categoriesCollection.findOne(
    { name, ...(exceptId && { _id: { $ne: exceptId } }) },
    { collation: { locale: "en", strength: 2 } }
  )) !== null;

export const createCategory = async (input: CategoryInput & { name: string }) => {
  if (await nameTaken(input.name)) return "duplicate";

  const doc = { isActive: true, ...input, createdAt: new Date() };
  const result = await categoriesCollection.insertOne(doc as CategoryDocument);
  return { ...doc, _id: result.insertedId };
};

export const updateCategory = async (id: string, input: CategoryInput) => {
  if (!ObjectId.isValid(id)) return null;
  const _id = new ObjectId(id);
  if (input.name && (await nameTaken(input.name, _id))) return "duplicate";

  return categoriesCollection.findOneAndUpdate(
    { _id },
    { $set: input },
    { returnDocument: "after" }
  );
};

// A category that any listing uses cannot be deleted.
export const deleteCategory = async (id: string) => {
  if (!ObjectId.isValid(id)) return "not-found";
  const _id = new ObjectId(id);
  if (await listingsCollection.findOne({ categoryId: _id })) return "in-use";

  const result = await categoriesCollection.deleteOne({ _id });
  return result.deletedCount ? "deleted" : "not-found";
};
