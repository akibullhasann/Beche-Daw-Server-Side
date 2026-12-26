import express from "express";
import { requireAuth } from "../../middlewares/require-auth.ts";
import reviewsController from "./reviews.controller.ts";

export const reviewsRouter = express.Router();

reviewsRouter.get("/testimonials", reviewsController.getTestimonials);
reviewsRouter.get("/my", requireAuth, reviewsController.getMyReviews);
reviewsRouter.post(
  "/",
  requireAuth,
  express.json(),
  reviewsController.postReview
);
