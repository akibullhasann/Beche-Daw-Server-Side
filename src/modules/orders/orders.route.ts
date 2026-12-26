import express from "express";
import { requireSellerWithOrders } from "../../middlewares/require-approved-seller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import ordersController from "./orders.controller.ts";

export const ordersRouter = express.Router();

ordersRouter.get("/my-purchase", requireAuth, ordersController.getMyOrders);
ordersRouter.get(
  "/notifications",
  requireAuth,
  ordersController.getMyNotifications
);
ordersRouter.get("/sales", requireSellerWithOrders, ordersController.getMySales);
ordersRouter.patch(
  "/:id/ship",
  requireSellerWithOrders,
  ordersController.shipOrder
);
ordersRouter.get("/:id", requireAuth, ordersController.getMyOrder);
ordersRouter.patch(
  "/:id/refund",
  requireAuth,
  express.json(),
  ordersController.askForRefund
);
ordersRouter.patch(
  "/:id/deliver",
  requireAuth,
  ordersController.deliverOrder
);
