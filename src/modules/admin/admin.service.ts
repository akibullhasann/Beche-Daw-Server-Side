import { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';
import { loadSellerListings } from '../listings/listings.service.ts';
import { loadBuyerOrders, loadSellerSales } from '../orders/orders.service.ts';
import { loadProfile } from '../users/users.service.ts';
import {
  toSummary,
  USER_PROJECTION,
  type AdminUserSummary,
  type AssignableRole,
  type SellerStatus,
  type UserDoc,
} from './admin.model.ts';

export async function listUsers(): Promise<AdminUserSummary[]> {
  const docs = await db
    .collection<UserDoc>('users')
    .find({}, { projection: USER_PROJECTION })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  return docs.map(toSummary);
}

// One account with the orders it placed, its listings and its sales.
export async function loadUserDetails(id: string) {
  const profile = await loadProfile(id);
  if (!profile) return null;

  const [orders, listings, sales] = await Promise.all([
    loadBuyerOrders(id),
    loadSellerListings(id),
    loadSellerSales(id),
  ]);
  return { profile, orders, listings, sales };
}

export async function updateUserRole(
  id: string,
  role: AssignableRole
): Promise<AdminUserSummary | null> {
  if (!ObjectId.isValid(id)) return null;

  const updated = await db.collection<UserDoc>('users').findOneAndUpdate(
    { _id: new ObjectId(id) },
    {
      $set: {
        role,
        // New sellers start pending; admin approves/rejects separately.
        sellerStatus: role === 'seller' ? 'pending' : null,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after', projection: USER_PROJECTION }
  );

  return updated ? toSummary(updated) : null;
}

export async function updateSellerStatus(
  id: string,
  sellerStatus: SellerStatus
): Promise<AdminUserSummary | null> {
  if (!ObjectId.isValid(id)) return null;

  // Only seller accounts can be approved/rejected.
  const updated = await db.collection<UserDoc>('users').findOneAndUpdate(
    { _id: new ObjectId(id), role: 'seller' },
    {
      $set: {
        sellerStatus,
        updatedAt: new Date(),
        ...(sellerStatus === 'approved' && { sellerApprovedAt: new Date() }),
      },
    },
    { returnDocument: 'after', projection: USER_PROJECTION }
  );

  return updated ? toSummary(updated) : null;
}
