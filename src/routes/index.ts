import { Router } from "express";
import { adminRouter } from "../modules/admin/admin.route.ts";
import { aiAssistantRouter } from "../modules/aiAssistant/aiAssistant.route.ts";
import { analyticsRouter } from "../modules/analytics/analytics.route.ts";
import { availabilityRouter } from "../modules/availability/availability.route.ts";
import { categoriesRouter } from "../modules/categories/categories.route.ts";
import { listingsRouter } from "../modules/listings/listings.route.ts";
import { ordersRouter } from "../modules/orders/orders.route.ts";
import { paymentRouter } from "../modules/payments/payments.route.ts";
import { reviewsRouter } from "../modules/reviews/reviews.route.ts";
import { sellerApplicationsRouter } from "../modules/sellerApplications/sellerApplications.route.ts";
import { usersRouter } from "../modules/users/users.route.ts";
import { wishlistRouter } from "../modules/wishlist/wishlist.route.ts";



export const router = Router()

router.use(analyticsRouter) // before /admin, it has its own full paths
router.use('/admin', adminRouter)
router.use('/ai', aiAssistantRouter)
router.use('/availability', availabilityRouter)
router.use('/categories', categoriesRouter)
router.use('/listings', listingsRouter)
router.use('/orders', ordersRouter)
router.use('/payments', paymentRouter)
router.use('/reviews', reviewsRouter)
router.use('/seller-applications', sellerApplicationsRouter)
router.use('/users', usersRouter)
router.use('/wishlist', wishlistRouter)