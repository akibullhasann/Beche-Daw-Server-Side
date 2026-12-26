import type { Request, Response } from "express";
import {
  createListing,
  loadAdminListings,
  loadListingById,
  loadListings,
  loadSellerListings,
  setListingFeatured,
  setListingStatus,
} from "./listings.service.ts";

const getListings = async (_req: Request, res: Response) => {
  const listings = await loadListings();
  res.send({ data: listings });
};

const getListing = async (req: Request, res: Response) => {
  try {
    const listing = await loadListingById(String(req.params.id));
    if (!listing) {
      res.status(404).json({ error: "Listing not found." });
      return;
    }
    res.json({ data: listing });
  } catch (error) {
    console.error("Could not load listing", error);
    res.status(500).json({ error: "Could not load the listing." });
  }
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

const getAdminListings = async (_req: Request, res: Response) => {
  try {
    res.json({ data: await loadAdminListings() });
  } catch (error) {
    console.error("Could not load admin listings", error);
    res.status(500).json({ error: "Could not load listings." });
  }
};

const patchListingStatus = async (req: Request, res: Response) => {
  const status = req.body?.status;
  if (status !== "approved" && status !== "rejected") {
    res.status(400).json({ error: "Status must be approved or rejected." });
    return;
  }

  try {
    const updated = await setListingStatus(String(req.params.id), status);
    if (!updated) {
      res.status(404).json({ error: "Listing not found or already sold." });
      return;
    }
    res.json({ data: updated });
  } catch (error) {
    console.error("Could not update listing status", error);
    res.status(500).json({ error: "Could not update the listing." });
  }
};

const patchListingFeatured = async (req: Request, res: Response) => {
  const isFeatured = req.body?.isFeatured;
  if (typeof isFeatured !== "boolean") {
    res.status(400).json({ error: "isFeatured must be true or false." });
    return;
  }

  try {
    const updated = await setListingFeatured(String(req.params.id), isFeatured);
    if (!updated) {
      res.status(404).json({ error: "Listing not found or not live." });
      return;
    }
    res.json({ data: updated });
  } catch (error) {
    console.error("Could not update featured listing", error);
    res.status(500).json({ error: "Could not update the listing." });
  }
};

export default {
  getAdminListings,
  getListing,
  getListings,
  getMyListings,
  patchListingFeatured,
  patchListingStatus,
  postListing,
};