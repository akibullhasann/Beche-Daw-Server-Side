import { ObjectId } from "mongodb";
import Stripe from "stripe";
import { listingsCollection } from "../listings/listings.model.ts";
import { ordersCollection } from "../orders/orders.model.ts";
import { usersCollection } from "../users/users.model.ts";
import { paymentsCollection } from "./payments.model.ts";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const clientUrl = (process.env.CLIENT_HOST_URL || "http://localhost:3000")
    .trim()
    .replace(/\/+$/, "");

const loadAllPayments = async()=>{
    const cursor = paymentsCollection.find();
    return await cursor.toArray();
}

type CheckoutResult =
    | { ok: true; url: string | null }
    | { ok: false; status: 400 | 403 | 404; error: string };

// Buy Now: opens a Stripe payment page and saves a pending order for it.
const startCheckout = async (
    buyerId: string,
    listingId: string,
    integrationIdentifier?: string
): Promise<CheckoutResult> => {
    if (!ObjectId.isValid(listingId)) {
        return { ok: false, status: 400, error: "Invalid listing id." };
    }

    const listing = await listingsCollection.findOne({
        _id: new ObjectId(listingId),
        status: { $in: ["approved", "active"] },
    });
    if (!listing) {
        return { ok: false, status: 404, error: "This listing is no longer available." };
    }
    if (String(listing.sellerId) === buyerId) {
        return { ok: false, status: 403, error: "You cannot buy your own listing." };
    }

    const buyer = await usersCollection.findOne({ _id: new ObjectId(buyerId) });
    const seller = await usersCollection.findOne({ _id: listing.sellerId });
    if (!buyer || buyer.role === "admin") {
        return { ok: false, status: 403, error: "Admins cannot buy listings." };
    }

    // 1) Create the Stripe page. The price always comes from our database.
    const session = await stripe.checkout.sessions.create({
        mode: "payment",
        allowed_payment_method_types: ["card"],
        customer_email: buyer.email,
        line_items: [
            {
                quantity: 1,
                price_data: {
                    currency: "gbp",
                    unit_amount: Math.round(listing.price * 100), // pounds -> pence
                    product_data: { name: listing.title },
                },
            },
        ],
        shipping_address_collection: { allowed_countries: ["GB", "BD"] },
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60, // Stripe's minimum is 30 minutes
        success_url: `${clientUrl}/payment/success`,
        cancel_url: `${clientUrl}/payment/fail`,
        integration_identifier: integrationIdentifier, // name of this checkout in Stripe
    });

    // 2) Save the order and its payment as pending until Stripe confirms.
    const now = new Date();
    const orderId = new ObjectId();
    await ordersCollection.insertOne({
        _id: orderId,
        listingId: listing._id,
        sellerId: listing.sellerId,
        buyerId: buyer._id,
        listingTitle: listing.title,
        buyerName: buyer.name,
        sellerName: seller?.name,
        sellerLocation: listing.location,
        amount: listing.price,
        orderStatus: "pending",
        paymentStatus: "pending",
        createdAt: now,
        updatedAt: now,
    });
    await paymentsCollection.insertOne({
        _id: new ObjectId(),
        orderId,
        transactionId: session.id,
        amount: listing.price,
        currency: "gbp",
        method: "stripe",
        status: "pending",
        createdAt: now,
    });

    return { ok: true, url: session.url };
}

// Stripe says the buyer paid.
const completePayment = async (session: Stripe.Checkout.Session) => {
    const payment = await paymentsCollection.findOne({ transactionId: session.id });
    // Not our payment, or Stripe sent the same message twice.
    if (!payment || payment.status !== "pending") return;

    // 1) Mark the order as paid and save where to send the item.
    const shipping = session.collected_information?.shipping_details;
    const address = shipping?.address;
    const order = await ordersCollection.findOneAndUpdate(
        { _id: payment.orderId },
        {
            $set: {
                orderStatus: "confirmed",
                paymentStatus: "paid",
                buyerLocation: [
                    address?.line1,
                    address?.line2,
                    address?.city,
                    address?.postal_code,
                    address?.country,
                ].filter(Boolean).join(", "),
                shippingAddress: {
                    fullName: shipping?.name ?? "",
                    line1: address?.line1 ?? "",
                    line2: address?.line2 ?? "",
                    city: address?.city ?? "",
                    postalCode: address?.postal_code ?? "",
                    country: address?.country ?? "",
                },
                updatedAt: new Date(),
            },
        },
        { returnDocument: "after" }
    );
    if (!order) return;

    // 2) Mark the listing as sold, so nobody else can buy it.
    const sold = await listingsCollection.updateOne(
        { _id: order.listingId, status: { $in: ["approved", "active"] } },
        { $set: { status: "sold", updatedAt: new Date() } }
    );

    // 3) If another buyer already paid for this item, give this buyer their money back.
    const otherPaidOrder =
        sold.modifiedCount === 0 &&
        (await ordersCollection.findOne({
            _id: { $ne: order._id },
            listingId: order.listingId,
            paymentStatus: "paid",
        }));
    if (otherPaidOrder) {
        await stripe.refunds.create(
            { payment_intent: session.payment_intent as string },
            { idempotencyKey: `refund-${session.id}` } // never refund twice
        );
        await ordersCollection.updateOne(
            { _id: order._id },
            { $set: { orderStatus: "refunded", paymentStatus: "refunded" } }
        );
    }

    // 4) Update the payment last: if a step above fails, Stripe's next try runs them again.
    await paymentsCollection.updateOne(
        { _id: payment._id },
        { $set: { status: otherPaidOrder ? "refunded" : "paid" } }
    );
}

// The buyer never paid and the Stripe page closed.
const cancelPayment = async (session: Stripe.Checkout.Session) => {
    const payment = await paymentsCollection.findOne({ transactionId: session.id });
    if (!payment || payment.status !== "pending") return;

    await ordersCollection.updateOne(
        { _id: payment.orderId },
        { $set: { orderStatus: "cancelled", paymentStatus: "failed", updatedAt: new Date() } }
    );
    await paymentsCollection.updateOne(
        { _id: payment._id },
        { $set: { status: "failed" } }
    );
}

export default {
    loadAllPayments,
    startCheckout,
    completePayment,
    cancelPayment
}
