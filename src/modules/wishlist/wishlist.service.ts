import { ObjectId } from "mongodb";
import { listingsCollection } from "../listings/listings.model.ts";
import { liveFilter } from "../listings/listings.service.ts";
import { usersCollection } from "../users/users.model.ts";
import type { WishlistItem } from "./wishlist.model.ts";

// The user's saved items, newest first.
export const loadWishlist = async (userId: string): Promise<WishlistItem[]> => {
  const user = await usersCollection.findOne(
    { _id: new ObjectId(userId) },
    { projection: { wishlist: 1 } }
  );
  const ids = user?.wishlist ?? [];

  const listings = await listingsCollection
    .find({ ...(await liveFilter()), _id: { $in: ids } })
    .toArray();

  return ids.reverse().map((id) => ({
    listingId: String(id),
    listing: listings.find((listing) => listing._id.equals(id)) ?? null,
  }));
};

// Saves one live listing. Returns false when the listing is not live.
export const addToWishlist = async (userId: string, listingId: string) => {
  const listing = await listingsCollection.findOne({
    ...(await liveFilter()),
    _id: new ObjectId(listingId),
  });
  if (!listing) return false;

  // $addToSet never saves the same id twice.
  await usersCollection.updateOne(
    { _id: new ObjectId(userId) },
    { $addToSet: { wishlist: listing._id } }
  );
  return true;
};

export const removeFromWishlist = async (userId: string, listingId: string) => {
  await usersCollection.updateOne(
    { _id: new ObjectId(userId) },
    { $pull: { wishlist: new ObjectId(listingId) } }
  );
};
