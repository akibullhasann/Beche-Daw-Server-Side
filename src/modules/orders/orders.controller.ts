import type { Request, Response } from "express";
import paymentsService from "../payments/payments.service.ts";
import {
  declineRefund,
  loadAllOrders,
  loadBuyerOrder,
  loadBuyerOrders,
  loadNotifications,
  loadSellerSales,
  markOrderDelivered,
  markOrderShipped,
  requestRefund,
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

// Admin refunds a paid order, or says no to the buyer's refund request.
const patchOrderStatus = async (req: Request, res: Response) => {
  const status = req.body?.status;
  if (status !== "refunded" && status !== "refund_declined") {
    res
      .status(400)
      .json({ error: "Status must be refunded or refund_declined." });
    return;
  }

  try {
    const orderId = String(req.params.id);
    const result =
      status === "refunded"
        ? await paymentsService.refundOrder(orderId)
        : await declineRefund(orderId);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ data: result.order });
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
    const userId = (res.locals.user as { id?: string } | undefined)?.id;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const orderId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;
    const result = await markOrderDelivered(userId, orderId ?? "");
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

const getMyOrder = async (req: Request, res: Response) => {
  try {
    const order = await loadBuyerOrder(
      res.locals.user.id,
      String(req.params.id)
    );
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    res.json({ data: order });
  } catch (error) {
    console.error("Could not load order", error);
    res.status(500).json({ error: "Could not load this order." });
  }
};

const askForRefund = async (req: Request, res: Response) => {
  try {
    const result = await requestRefund(
      res.locals.user.id,
      String(req.params.id),
      req.body?.reason
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ data: result.order });
  } catch (error) {
    console.error("Could not request refund", error);
    res.status(500).json({ error: "Could not send your refund request." });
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
  getMyOrder,
  getMyOrders,
  askForRefund,
  getMyNotifications,
  getMySales,
  shipOrder,
  deliverOrder,
};
