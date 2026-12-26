import express from "express";
import categoriesController from "./categories.controller.ts";

export const categoriesRouter = express.Router();

categoriesRouter.get("/", categoriesController.getCategories);
