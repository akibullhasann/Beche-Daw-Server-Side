
import express, { Router } from "express";

import { requireAdmin } from "../../middlewares/require-admin.ts";
import { requireAuth } from "../../middlewares/require-auth.ts";
import paymentsController from "./payments.controller.ts";

export const paymentRouter = Router();

paymentRouter.get('/', requireAdmin, paymentsController.getAllPayments);
paymentRouter.post('/checkout', requireAuth, express.json(), paymentsController.postCheckout);
// Stripe signs the raw body, so this route must not use express.json().
paymentRouter.post('/webhook/stripe', express.raw({ type: "application/json" }), paymentsController.postStripeWebhook);