import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export interface UserDocument {
  _id: ObjectId;
  name: string;
  email: string;
  phone?: string | null;
  address?: string | null;
  role?: "user" | "seller" | "admin";
  sellerStatus?: "pending" | "approved" | "rejected" | "suspended" | null;
  sellerApprovedAt?: Date;
  isBanned?: boolean;
  profileImage?: string | null;
  businessName?: string;
  businessDescription?: string;
  nidOrDocument?: string | null;
  wishlist?: ObjectId[]; // ids of the saved listings
}

export interface ProfileDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  role: string;
  sellerStatus: string | null;
  profileImage: string | null;
  businessName: string;
  businessDescription: string;
}

export const usersCollection = db.collection<UserDocument>("users");
