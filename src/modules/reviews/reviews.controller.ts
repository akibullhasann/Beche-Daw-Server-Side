import type { Request, Response } from "express";
import {
  createReview,
  hideReview,
  loadAllReviews,
  loadMyReviews,
  loadTestimonials,
} from "./reviews.service.ts";

const getMyReviews = async (_req: Request, res: Response) => {
  try {
    const reviews = await loadMyReviews(res.locals.user.id);
    res.json({ data: reviews });
  } catch (error) {
    console.error("Could not load reviews", error);
    res.status(500).json({ error: "Could not load your reviews." });
  }
};

const getTestimonials = async (_req: Request, res: Response) => {
  try {
    res.json({ data: await loadTestimonials() });
  } catch (error) {
    console.error("Could not load testimonials", error);
    res.status(500).json({ error: "Could not load testimonials." });
  }
};

const postReview = async (req: Request, res: Response) => {
  try {
    // reviewerId comes from verified auth middleware, never from req.body.
    const result = await createReview(res.locals.user.id, req.body ?? {});
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Review submitted",
      data: { review: result.review },
    });
  } catch (error) {
    console.error("Could not save review", error);
    res.status(500).json({ error: "Could not save your review." });
  }
};

const getAdminReviews = async (_req: Request, res: Response) => {
  try {
    res.json({ data: await loadAllReviews() });
  } catch (error) {
    console.error("Could not load all reviews", error);
    res.status(500).json({ error: "Could not load reviews." });
  }
};

const removeReview = async (req: Request, res: Response) => {
  try {
    const removed = await hideReview(String(req.params.id));
    if (!removed) {
      res.status(404).json({ error: "Review not found." });
      return;
    }
    res.json({ success: true, message: "Review removed" });
  } catch (error) {
    console.error("Could not remove review", error);
    res.status(500).json({ error: "Could not remove the review." });
  }
};

export default {
  getAdminReviews,
  getMyReviews,
  getTestimonials,
  postReview,
  removeReview,
};
