import { ObjectId } from "mongodb";
import Stripe from "stripe";
import { listingsCollection } from "../listings/listings.model.ts";
import { ordersCollection } from "../orders/orders.model.ts";
import { usersCollection } from "../users/users.model.ts";
import { paymentsCollection, type PaymentDocument } from "./payments.model.ts";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const clientUrl = (process.env.CLIENT_HOST_URL || "http://localhost:3000")
    .trim()
    .replace(/\/+$/, "");

// Stripe counts money in pence.
const toPence = (pounds: number) => Math.round(pounds * 100);

const loadAllPayments = async()=>{
    const cursor = paymentsCollection.find();
    return await cursor.toArray();
}

type CheckoutResult =
    | { ok: true; url: string | null }
    | { ok: false; status: 400 | 403 | 404; error: string };

// Opens one Stripe payment page for all the listings and saves a pending order for each one.
const startCheckout = async (
    buyerId: string,
    listingIds: string[],
    integrationIdentifier?: string
): Promise<CheckoutResult> => {
    const ids = [...new Set(listingIds)]; // the same item is never paid twice
    if (ids.length === 0 || !ids.every((id) => ObjectId.isValid(id))) {
        return { ok: false, status: 400, error: "Invalid listing id." };
    }

    const listings = await listingsCollection
        .find({
            _id: { $in: ids.map((id) => new ObjectId(id)) },
            status: { $in: ["approved", "active"] },
        })
        .toArray();
    if (listings.length !== ids.length) {
        return { ok: false, status: 404, error: "This listing is no longer available." };
    }
    if (listings.some((listing) => String(listing.sellerId) === buyerId)) {
        return { ok: false, status: 403, error: "You cannot buy your own listing." };
    }

    const buyer = await usersCollection.findOne({ _id: new ObjectId(buyerId) });
    const sellers = await usersCollection
        .find({ _id: { $in: listings.map((listing) => listing.sellerId) } })
        .toArray();
    if (!buyer || buyer.role === "admin") {
        return { ok: false, status: 403, error: "Admins cannot buy listings." };
    }

    // 1) Create the Stripe page. The price always comes from our database.
    const session = await stripe.checkout.sessions.create({
        mode: "payment",
        allowed_payment_method_types: ["card"],
        customer_email: buyer.email,
        line_items: listings.map((listing) => ({
            quantity: 1,
            price_data: {
                currency: "gbp",
                unit_amount: toPence(listing.price),
                product_data: { name: listing.title },
            },
        })),
        shipping_address_collection: { allowed_countries: ["GB", "BD"] },
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60, // Stripe's minimum is 30 minutes
        // The success page takes these items out of the cart.
        success_url: `${clientUrl}/payment/success?items=${ids.join(",")}`,
        cancel_url: `${clientUrl}/payment/fail`,
        integration_identifier: integrationIdentifier, // name of this checkout in Stripe
    });

    // 2) Save one order and one payment per item as pending until Stripe confirms.
    const now = new Date();
    const orders = listings.map((listing) => ({
        _id: new ObjectId(),
        listingId: listing._id,
        sellerId: listing.sellerId,
        buyerId: buyer._id,
        listingTitle: listing.title,
        buyerName: buyer.name,
        sellerName: sellers.find((seller) => seller._id.equals(listing.sellerId))?.name,
        sellerLocation: listing.location,
        amount: listing.price,
        orderStatus: "pending" as const,
        paymentStatus: "pending" as const,
        createdAt: now,
        updatedAt: now,
    }));
    await ordersCollection.insertMany(orders);
    await paymentsCollection.insertMany(
        orders.map((order, index) => ({
            _id: new ObjectId(),
            orderId: order._id,
            // transactionId must be unique: "cs_123", then "cs_123-2", "cs_123-3"...
            transactionId: index === 0 ? session.id : `${session.id}-${index + 1}`,
            amount: order.amount,
            currency: "gbp",
            method: "stripe",
            status: "pending" as const,
            createdAt: now,
        }))
    );

    return { ok: true, url: session.url };
}

// The payments of one Stripe page that are not finished yet (one per item).
// Empty if it is not our payment, or Stripe sent the same message twice.
const loadPendingPayments = (session: Stripe.Checkout.Session) =>
    paymentsCollection
        .find({ transactionId: { $regex: `^${session.id}` }, status: "pending" })
        .toArray();

// Stripe says the buyer paid.
const completePayment = async (session: Stripe.Checkout.Session) => {
    for (const payment of await loadPendingPayments(session)) {
        await completeItem(session, payment);
    }
}

// Finishes one item of a paid Stripe page.
const completeItem = async (session: Stripe.Checkout.Session, payment: PaymentDocument) => {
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

    // 3) If another buyer already paid for this item, give this buyer the money back for it.
    const otherPaidOrder =
        sold.modifiedCount === 0 &&
        (await ordersCollection.findOne({
            _id: { $ne: order._id },
            listingId: order.listingId,
            paymentStatus: "paid",
        }));
    if (otherPaidOrder) {
        await stripe.refunds.create(
            {
                payment_intent: session.payment_intent as string,
                amount: toPence(order.amount), // only this item, not the whole cart
            },
            { idempotencyKey: `refund-${payment.transactionId}` } // never refund twice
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
    const payments = await loadPendingPayments(session);

    await ordersCollection.updateMany(
        { _id: { $in: payments.map((payment) => payment.orderId) } },
        { $set: { orderStatus: "cancelled", paymentStatus: "failed", updatedAt: new Date() } }
    );
    await paymentsCollection.updateMany(
        { _id: { $in: payments.map((payment) => payment._id) } },
        { $set: { status: "failed" } }
    );
}

export default {
    loadAllPayments,
    startCheckout,
    completePayment,
    cancelPayment
}
