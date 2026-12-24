import express from "express";
import { requireApprovedSeller } from "../../middlewares/require-approved-seller.ts";
import ordersController from "./orders.controller.ts";

export const ordersRouter = express.Router();

ordersRouter.get("/sales", requireApprovedSeller, ordersController.getMySales);
ordersRouter.patch(
  "/:id/ship",
  requireApprovedSeller,
  ordersController.shipOrder
);
