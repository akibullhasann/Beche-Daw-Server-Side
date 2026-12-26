import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { isActiveCategory } from "../categories/categories.service.ts";
import type {
  CreateListingInput,
  ListingCondition,
  ListingSort,
  ListListingsQuery,
} from "./listings.model.ts";
import {
  createListing,
  deleteListing,
  loadAdminListings,
  loadListingById,
  loadListings,
  loadSellerListings,
  searchListings,
  setListingFeatured,
  setListingStatus,
  updateListing,
} from "./listings.service.ts";

const CONDITIONS: ListingCondition[] = ["new", "like-new", "used", "refurbished"];
const SORT_OPTIONS: ListingSort[] = ["newest", "price_asc", "price_desc", "popular"];
const MAX_TEXT = 100;
const MAX_LIMIT = 50;

// Values in the address are text. Empty ones count as not given.
const toText = (value: unknown) =>
  (typeof value === "string" && value.trim()) || undefined;
const toNumber = (value: unknown) => {
  const text = toText(value);
  return text === undefined ? undefined : Number(text);
};

const isPrice = (value = 0) => Number.isFinite(value) && value >= 0;
const isCount = (value = 1) => Number.isInteger(value) && value >= 1;

// Returns the message to show when a value is not allowed.
const findQueryError = (query: ListListingsQuery) => {
  const { search = "", location = "", category, condition, sort } = query;
  const { minPrice, maxPrice, page, limit = 1 } = query;

  if (search.length > MAX_TEXT || location.length > MAX_TEXT) {
    return `Search and location can have up to ${MAX_TEXT} characters.`;
  }
  if (category && !ObjectId.isValid(category)) return "Category is not valid.";
  if (condition && !CONDITIONS.includes(condition)) {
    return "Condition is not valid.";
  }
  if (sort && !SORT_OPTIONS.includes(sort)) return "Sort is not valid.";
  if (!isPrice(minPrice) || !isPrice(maxPrice)) {
    return "Prices must be 0 or more.";
  }
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return "Minimum price cannot be more than maximum price.";
  }
  if (!isCount(page) || !isCount(limit) || limit > MAX_LIMIT) {
    return "Page or limit is not valid.";
  }
  return null;
};

const isText = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() !== "" && value.length <= max;

// Checks the create and edit form. Returns the message to show when a field is wrong.
const findListingError = async (input: Partial<CreateListingInput> = {}) => {
  const { title, description, location, price, condition, images } = input;

  if (!isText(title, 80)) return "Title must be 1 to 80 characters.";
  if (!isText(description, 1200)) {
    return "Description must be 1 to 1200 characters.";
  }
  if (!isText(location, 100)) return "Location must be 1 to 100 characters.";
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
    return "Price must be more than 0.";
  }
  if (!condition || !CONDITIONS.includes(condition)) {
    return "Condition is not valid.";
  }
  if (
    !Array.isArray(images) ||
    images.length < 1 ||
    images.length > 5 ||
    !images.every(
      (image) => typeof image === "string" && image.startsWith("https://")
    )
  ) {
    return "Add 1 to 5 photos.";
  }
  if (!(await isActiveCategory(String(input.categoryId)))) {
    return "Choose a category from the list.";
  }
  return null;
};

const getListings = async (req: Request, res: Response) => {
  // No search values: home, cart and checkout need every live listing.
  if (Object.keys(req.query).length === 0) {
    res.send({ data: await loadListings() });
    return;
  }

  const query: ListListingsQuery = {
    search: toText(req.query.search),
    category: toText(req.query.category),
    minPrice: toNumber(req.query.minPrice),
    maxPrice: toNumber(req.query.maxPrice),
    condition: toText(req.query.condition) as ListingCondition | undefined,
    location: toText(req.query.location),
    isFeatured: req.query.isFeatured === "true",
    sort: toText(req.query.sort) as ListingSort | undefined,
    page: toNumber(req.query.page),
    limit: toNumber(req.query.limit),
  };
  const queryError = findQueryError(query);
  if (queryError) {
    res.status(400).json({ error: queryError });
    return;
  }

  try {
    const { listings, meta } = await searchListings(query);
    res.json({ data: listings, meta });
  } catch (error) {
    console.error("Could not search listings", error);
    res.status(500).json({ error: "Could not load listings." });
  }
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

    const listingError = await findListingError(req.body);
    if (listingError) {
      res.status(400).json({ error: listingError });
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

const LOCKED_ERROR =
  "This listing is sold or a buyer is paying for it now, so it cannot be changed.";

const patchListing = async (req: Request, res: Response) => {
  try {
    const listingError = await findListingError(req.body);
    if (listingError) {
      res.status(400).json({ error: listingError });
      return;
    }

    const sellerId = String(res.locals.seller.id);
    const updated = await updateListing(String(req.params.id), sellerId, req.body);
    if (updated === "not-found") {
      res.status(404).json({ error: "Listing not found." });
      return;
    }
    if (updated === "locked") {
      res.status(409).json({ error: LOCKED_ERROR });
      return;
    }
    res.json({ data: updated });
  } catch (error) {
    console.error("Could not update listing", error);
    res.status(500).json({ error: "Could not save the listing." });
  }
};

const removeListing = async (req: Request, res: Response) => {
  try {
    const sellerId = String(res.locals.seller.id);
    const deleted = await deleteListing(String(req.params.id), sellerId);
    if (deleted === "not-found") {
      res.status(404).json({ error: "Listing not found." });
      return;
    }
    if (deleted === "locked") {
      res.status(409).json({ error: LOCKED_ERROR });
      return;
    }
    res.json({ data: { deleted: true } });
  } catch (error) {
    console.error("Could not delete listing", error);
    res.status(500).json({ error: "Could not delete the listing." });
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
  patchListing,
  patchListingFeatured,
  patchListingStatus,
  postListing,
  removeListing,
};