import type { ListingDocument } from "../listings/listings.model.ts";

// The wishlist itself is the `wishlist` array of listing ids on each user.
// listing is null when the item is sold, hidden or deleted.
export interface WishlistItem {
  listingId: string;
  listing: ListingDocument | null;
}
