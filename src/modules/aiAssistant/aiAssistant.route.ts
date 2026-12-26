import express from "express";
import { requireAuth } from "../../middlewares/require-auth.ts";
import aiAssistantController from "./aiAssistant.controller.ts";

export const aiAssistantRouter = express.Router();

aiAssistantRouter.post(
  "/chat",
  requireAuth,
  express.json(),
  aiAssistantController.postChat
);
