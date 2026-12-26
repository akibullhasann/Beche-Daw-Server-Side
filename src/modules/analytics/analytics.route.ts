import express from "express";
import { requireAdmin } from "../../middlewares/require-admin.ts";
import { requireApprovedSeller } from "../../middlewares/require-approved-seller.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import analyticsController from "./analytics.controller.ts";

export const analyticsRouter = express.Router();

analyticsRouter.get(
  "/buyer/analytics/overview",
  requireAuth,
  analyticsController.getBuyerOverview
);
analyticsRouter.get(
  "/seller/analytics/overview",
  requireApprovedSeller,
  analyticsController.getSellerOverview
);
analyticsRouter.get(
  "/admin/analytics/overview",
  requireAdmin,
  analyticsController.getAdminOverview
);
