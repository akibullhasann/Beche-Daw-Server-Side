import type { Request, Response } from "express";
import {
  loadAdminOverview,
  loadBuyerOverview,
  loadSellerOverview,
} from "./analytics.service.ts";

// Sends the numbers, or an error message if loading them fails.
const sendOverview = async (res: Response, load: () => Promise<unknown>) => {
  try {
    res.json({ data: await load() });
  } catch (error) {
    console.error("Could not load dashboard overview", error);
    res.status(500).json({ error: "Could not load your overview." });
  }
};

// The id always comes from the verified login, never from the request.
const getBuyerOverview = (_req: Request, res: Response) =>
  sendOverview(res, () => loadBuyerOverview(res.locals.user.id));

const getSellerOverview = (_req: Request, res: Response) =>
  sendOverview(res, () => loadSellerOverview(res.locals.seller.id));

const getAdminOverview = (_req: Request, res: Response) =>
  sendOverview(res, loadAdminOverview);

export default { getBuyerOverview, getSellerOverview, getAdminOverview };
