import type { Request, Response } from "express";
import type { CategoryInput } from "./categories.model.ts";
import {
  createCategory,
  deleteCategory,
  loadActiveCategories,
  loadAdminCategories,
  updateCategory,
} from "./categories.service.ts";

const DUPLICATE_ERROR = "A category with this name already exists.";

// Keeps only the allowed fields. Returns a message when a field is not valid.
function readInput(body: Record<string, unknown> = {}): CategoryInput | string {
  const input: CategoryInput = {};

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 50) {
      return "Name must be 2 to 50 characters.";
    }
    input.name = name;
  }
  if (body.description !== undefined) {
    if (typeof body.description !== "string" || body.description.length > 300) {
      return "Description must be 300 characters or less.";
    }
    input.description = body.description.trim();
  }
  if (body.image !== undefined) {
    // An empty string means "no image".
    if (
      typeof body.image !== "string" ||
      (body.image !== "" && !body.image.startsWith("https://"))
    ) {
      return "Image must be a valid https link.";
    }
    input.image = body.image;
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") {
      return "isActive must be true or false.";
    }
    input.isActive = body.isActive;
  }
  return input;
}

const getCategories = async (_req: Request, res: Response) => {
  try {
    res.json({ data: await loadActiveCategories() });
  } catch (error) {
    console.error("Could not load categories", error);
    res.status(500).json({ error: "Could not load categories." });
  }
};

const getAdminCategories = async (_req: Request, res: Response) => {
  try {
    res.json({ data: await loadAdminCategories() });
  } catch (error) {
    console.error("Could not load categories", error);
    res.status(500).json({ error: "Could not load categories." });
  }
};

const postCategory = async (req: Request, res: Response) => {
  const input = readInput(req.body);
  if (typeof input === "string") {
    res.status(400).json({ error: input });
    return;
  }
  const { name } = input;
  if (!name) {
    res.status(400).json({ error: "Name is required." });
    return;
  }

  try {
    const saved = await createCategory({ ...input, name });
    if (saved === "duplicate") {
      res.status(409).json({ error: DUPLICATE_ERROR });
      return;
    }
    res.status(201).json({ data: saved });
  } catch (error) {
    console.error("Could not create category", error);
    res.status(500).json({ error: "Could not save the category." });
  }
};

const patchCategory = async (req: Request, res: Response) => {
  const input = readInput(req.body);
  if (typeof input === "string") {
    res.status(400).json({ error: input });
    return;
  }
  if (Object.keys(input).length === 0) {
    res.status(400).json({ error: "Nothing to update." });
    return;
  }

  try {
    const updated = await updateCategory(String(req.params.id), input);
    if (updated === "duplicate") {
      res.status(409).json({ error: DUPLICATE_ERROR });
      return;
    }
    if (!updated) {
      res.status(404).json({ error: "Category not found." });
      return;
    }
    res.json({ data: updated });
  } catch (error) {
    console.error("Could not update category", error);
    res.status(500).json({ error: "Could not save the category." });
  }
};

const removeCategory = async (req: Request, res: Response) => {
  try {
    const result = await deleteCategory(String(req.params.id));
    if (result === "not-found") {
      res.status(404).json({ error: "Category not found." });
      return;
    }
    if (result === "in-use") {
      res.status(409).json({
        error: "This category has listings, so it cannot be deleted.",
      });
      return;
    }
    res.json({ data: { deleted: true } });
  } catch (error) {
    console.error("Could not delete category", error);
    res.status(500).json({ error: "Could not delete the category." });
  }
};

export default {
  getAdminCategories,
  getCategories,
  patchCategory,
  postCategory,
  removeCategory,
};
