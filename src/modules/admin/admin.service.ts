import { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';
import {
  toSummary,
  USER_PROJECTION,
  type AdminUserSummary,
  type AssignableRole,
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
        sellerStatus: role === 'seller' ? 'pending' : null,
        updatedAt: new Date(),
      },
    },
    { returnDocument: 'after', projection: USER_PROJECTION }
  );

  return updated ? toSummary(updated) : null;
}
