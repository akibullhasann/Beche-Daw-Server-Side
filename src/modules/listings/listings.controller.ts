import type { Request, Response } from "express";
import { createListing, loadListings, loadSellerListings } from "./listings.service.ts";

const getListings = async (_req: Request, res: Response) => {
  const listings = await loadListings();
  res.send({ data: listings });
};

const getMyListings = async (_req: Request, res: Response) => {
  try {
    const sellerId = (res.locals.seller as { id?: string } | undefined)?.id;
    if (!sellerId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const listings = await loadSellerListings(sellerId);
    res.json({ data: listings });
  } catch (error) {
    console.error("Could not load seller listings", error);
    res.status(500).json({ error: "Could not load your listings." });
  }
};

const postListing = async (req: Request, res: Response) => {
  try {
    const sellerId = (res.locals.seller as { id?: string } | undefined)?.id;
    if (!sellerId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    // sellerId comes from verified auth middleware, never from req.body.
    const saved = await createListing({ ...req.body, sellerId });
    res.status(201).json({ data: saved });
  } catch (error) {
    console.error("Could not create listing", error);
    res.status(500).json({ error: "Could not create listing." });
  }
};

export default {
  getListings,
  getMyListings,
  postListing,
};