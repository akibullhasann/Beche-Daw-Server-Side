import express from "express";
import { requireAuth } from "../../middlewares/require-auth.ts";
import sellerApplicationsController from "./sellerApplications.controller.ts";

export const sellerApplicationsRouter = express.Router();

sellerApplicationsRouter.post(
  "/",
  requireAuth,
  express.json(),
  sellerApplicationsController.postApplication
);
