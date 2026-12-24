import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export interface UserDocument {
  _id: ObjectId;
  name: string;
  email: string;
  phone?: string | null;
  role?: "user" | "seller" | "admin";
  sellerStatus?: "pending" | "approved" | "rejected" | null;
  profileImage?: string | null;
}

export interface ProfileDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  sellerStatus: string | null;
  profileImage: string | null;
}

export const usersCollection = db.collection<UserDocument>("users");
