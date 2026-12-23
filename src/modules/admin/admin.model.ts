import type { ObjectId } from 'mongodb';

export const ASSIGNABLE_ROLES = ['user', 'seller', 'admin'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const SELLER_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type SellerStatus = (typeof SELLER_STATUSES)[number];

export type AdminUserSummary = {
  id: string;
  name: string;
  email: string;
  role: AssignableRole;
  sellerStatus: SellerStatus | null;
  image?: string | null;
  createdAt?: string | null;
};

export type UserDoc = {
  _id: ObjectId;
  name?: string;
  email?: string;
  role?: string;
  sellerStatus?: string | null;
  profileImage?: string | null;
  createdAt?: Date | string;
};

export const USER_PROJECTION = {
  name: 1,
  email: 1,
  role: 1,
  sellerStatus: 1,
  profileImage: 1,
  createdAt: 1,
} as const;

export function toSummary(doc: UserDoc): AdminUserSummary {
  const status = doc.sellerStatus;
  return {
    id: String(doc._id),
    name: doc.name ?? '',
    email: doc.email ?? '',
    role: ASSIGNABLE_ROLES.includes(doc.role as AssignableRole)
      ? (doc.role as AssignableRole)
      : 'user',
    sellerStatus:
      status === 'pending' || status === 'approved' || status === 'rejected'
        ? status
        : null,
    image: doc.profileImage ?? null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}
