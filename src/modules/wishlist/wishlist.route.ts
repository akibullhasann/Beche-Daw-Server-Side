import express from "express";
import { requireAuth } from "../../middlewares/require-auth.ts";
import wishlistController from "./wishlist.controller.ts";

export const wishlistRouter = express.Router();

// Every route needs a signed-in user and only touches that user's own wishlist.
wishlistRouter.use(requireAuth);
wishlistRouter.get("/", wishlistController.getWishlist);
wishlistRouter.post("/:listingId", wishlistController.postWishlist);
wishlistRouter.delete("/:listingId", wishlistController.deleteWishlist);
