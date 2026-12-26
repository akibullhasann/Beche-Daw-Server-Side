import type { Request, Response } from "express";
import type Stripe from "stripe";
// payments.controller.ts
import paymentsService, { stripe } from "./payments.service.ts";

const getAllPayments = async (req: Request, res: Response) => {
    const payments = await paymentsService.loadAllPayments();
    res.send({ data: payments });
}

// Buy Now sends one listing id, the cart sends many. Sends back the link to the Stripe page.
const postCheckout = async (req: Request, res: Response) => {
    try {
        const result = await paymentsService.startCheckout(
            res.locals.user.id,
            [req.body?.listingIds ?? req.body?.listingId].flat().map(String),
            req.body?.integrationIdentifier
        );
        if (!result.ok) {
            res.status(result.status).json({ error: result.error });
            return;
        }
        res.json({ data: { url: result.url } });
    } catch (error) {
        console.error("Could not start checkout", error);
        res.status(500).json({ error: "Could not start the payment. Please try again." });
    }
}

// Stripe calls this after a payment. The signature proves the message is really from Stripe.
const postStripeWebhook = async (req: Request, res: Response) => {
    let event: Stripe.Event;
    try {
        event = stripe.webhooks.constructEvent(
            req.body,
            req.headers["stripe-signature"] as string,
            process.env.STRIPE_WEBHOOK_SECRET!
        );
    } catch (error) {
        console.error("Stripe webhook check failed", error);
        res.status(400).json({ error: "Invalid Stripe signature." });
        return;
    }

    try {
        if (event.type === "checkout.session.completed") {
            await paymentsService.completePayment(event.data.object);
        }
        if (event.type === "checkout.session.expired") {
            await paymentsService.cancelPayment(event.data.object);
        }
        res.json({ received: true });
    } catch (error) {
        console.error("Could not save Stripe payment", error);
        res.status(500).json({ error: "Could not save the payment." });
    }
}

export default{
    getAllPayments,
    postCheckout,
    postStripeWebhook
}