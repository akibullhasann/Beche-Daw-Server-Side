import express from "express";
import { requireApprovedSeller } from "../../middlewares/require-approved-seller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import ordersController from "./orders.controller.ts";

export const ordersRouter = express.Router();

ordersRouter.get("/my-purchase", requireAuth, ordersController.getMyOrders);
ordersRouter.get(
  "/notifications",
  requireAuth,
  ordersController.getMyNotifications
);
ordersRouter.get("/sales", requireApprovedSeller, ordersController.getMySales);
ordersRouter.patch(
  "/:id/ship",
  requireApprovedSeller,
  ordersController.shipOrder
);
ordersRouter.patch(
  "/:id/deliver",
  requireAuth,
  ordersController.deliverOrder
);
