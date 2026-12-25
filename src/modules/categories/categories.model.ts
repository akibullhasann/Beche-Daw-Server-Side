import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

/** Shape stored in the MongoDB `categories` collection. */
export interface CategoryDocument {
  _id: ObjectId;
  name: string;
  description?: string;
  image?: string;
  isActive: boolean;
  createdAt: Date;
}

/** Fields an admin can set. */
export type CategoryInput = Partial<
  Pick<CategoryDocument, "name" | "description" | "image" | "isActive">
>;

export const categoriesCollection =
  db.collection<CategoryDocument>("categories");
