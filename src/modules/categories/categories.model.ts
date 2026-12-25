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

export const categoriesCollection =
  db.collection<CategoryDocument>("categories");
