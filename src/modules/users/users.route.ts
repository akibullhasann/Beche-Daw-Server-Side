import express from "express";
import { requireAuth } from "../../middlewares/require-auth.ts";
import usersController from "./users.controller.ts";

export const usersRouter = express.Router();

usersRouter.get("/me", requireAuth, usersController.getMyProfile);
usersRouter.patch(
  "/me",
  requireAuth,
  express.json(),
  usersController.patchMyProfile
);
