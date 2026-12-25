import type { Request, Response } from "express";
import {
  loadAllOrders,
  loadBuyerOrders,
  loadNotifications,
  loadSellerSales,
  markOrderDelivered,
  markOrderRefunded,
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

const getAdminOrders = async (_req: Request, res: Response) => {
  try {
    res.json({ data: await loadAllOrders() });
  } catch (error) {
    console.error("Could not load admin orders", error);
    res.status(500).json({ error: "Could not load orders." });
  }
};

const patchOrderStatus = async (req: Request, res: Response) => {
  if (req.body?.status !== "refunded") {
    res.status(400).json({ error: "Status must be refunded." });
    return;
  }

  try {
    const updated = await markOrderRefunded(String(req.params.id));
    if (!updated) {
      res.status(404).json({ error: "Order not found or not paid." });
      return;
    }
    res.json({ data: updated });
  } catch (error) {
    console.error("Could not refund order", error);
    res.status(500).json({ error: "Could not update the order." });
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
  getAdminOrders,
  patchOrderStatus,
  getMyOrders,
  getMyNotifications,
  getMySales,
  shipOrder,
  deliverOrder,
};
