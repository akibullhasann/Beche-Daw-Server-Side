import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import {
  addToWishlist,
  loadWishlist,
  removeFromWishlist,
} from "./wishlist.service.ts";

const getWishlist = async (_req: Request, res: Response) => {
  try {
    const items = await loadWishlist(res.locals.user.id);
    res.json({ data: items, meta: { total: items.length } });
  } catch (error) {
    console.error("Could not load wishlist", error);
    res.status(500).json({ error: "Could not load your wishlist." });
  }
};

const postWishlist = async (req: Request, res: Response) => {
  const listingId = String(req.params.listingId);
  if (!ObjectId.isValid(listingId)) {
    res.status(400).json({ error: "Invalid listing id." });
    return;
  }

  try {
    const added = await addToWishlist(res.locals.user.id, listingId);
    if (!added) {
      res.status(404).json({ error: "This item is no longer available." });
      return;
    }
    res.json({ success: true, message: "Added to wishlist" });
  } catch (error) {
    console.error("Could not add to wishlist", error);
    res.status(500).json({ error: "Could not save this item." });
  }
};

const deleteWishlist = async (req: Request, res: Response) => {
  const listingId = String(req.params.listingId);
  if (!ObjectId.isValid(listingId)) {
    res.status(400).json({ error: "Invalid listing id." });
    return;
  }

  try {
    await removeFromWishlist(res.locals.user.id, listingId);
    res.json({ success: true, message: "Removed from wishlist" });
  } catch (error) {
    console.error("Could not remove from wishlist", error);
    res.status(500).json({ error: "Could not remove this item." });
  }
};

export default {
  deleteWishlist,
  getWishlist,
  postWishlist,
};
