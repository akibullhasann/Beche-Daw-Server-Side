import type { Request, Response } from "express";
import {
  loadBuyerOrders,
  loadNotifications,
  loadSellerSales,
  markOrderDelivered,
  markOrderShipped,
} from "./orders.service.ts";

const getMyOrders = async (_req: Request, res: Response) => {
  try {
    const buyerId = (res.locals.user as { id?: string } | undefined)?.id;
    if (!buyerId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const orders = await loadBuyerOrders(buyerId);
    res.json({ data: orders });
  } catch (error) {
    console.error("Could not load buyer orders", error);
    res.status(500).json({ error: "Could not load your purchases." });
  }
};

const getMySales = async (_req: Request, res: Response) => {
  try {
    const sellerId = (res.locals.seller as { id?: string } | undefined)?.id;
    if (!sellerId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const sales = await loadSellerSales(sellerId);
    res.json({ data: sales });
  } catch (error) {
    console.error("Could not load seller sales", error);
    res.status(500).json({ error: "Could not load your sales." });
  }
};

const shipOrder = async (req: Request, res: Response) => {
  try {
    const sellerId = (res.locals.seller as { id?: string } | undefined)?.id;
    if (!sellerId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const orderId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;
    const result = await markOrderShipped(sellerId, orderId ?? "");
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({ success: true, data: { order: result.order } });
  } catch (error) {
    console.error("Could not mark order shipped", error);
    res.status(500).json({ error: "Could not update the order." });
  }
};

const deliverOrder = async (req: Request, res: Response) => {
  try {
    const buyerId = (res.locals.user as { id?: string } | undefined)?.id;
    if (!buyerId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const orderId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;
    const result = await markOrderDelivered(buyerId, orderId ?? "");
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({ success: true, data: { order: result.order } });
  } catch (error) {
    console.error("Could not mark order delivered", error);
    res.status(500).json({ error: "Could not confirm delivery." });
  }
};

const getMyNotifications = async (_req: Request, res: Response) => {
  try {
    const userId = (res.locals.user as { id?: string } | undefined)?.id;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const notifications = await loadNotifications(userId);
    res.json({ data: notifications });
  } catch (error) {
    console.error("Could not load notifications", error);
    res.status(500).json({ error: "Could not load your notifications." });
  }
};

export default {
  getMyOrders,
  getMyNotifications,
  getMySales,
  shipOrder,
  deliverOrder,
};
