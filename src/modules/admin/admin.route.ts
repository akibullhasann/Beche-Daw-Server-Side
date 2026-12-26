import express, { Router } from 'express';
import { requireAdmin } from '../../middlewares/require-admin.ts';
import categoriesController from '../categories/categories.controller.ts';
import listingsController from '../listings/listings.controller.ts';
import ordersController from '../orders/orders.controller.ts';
import reviewsController from '../reviews/reviews.controller.ts';
import { changeUserRole, getAllUsers, getUserDetails } from './admin.controller.ts';

export const adminRouter = Router();

adminRouter.use(requireAdmin);
adminRouter.use(express.json());

adminRouter.get('/users', getAllUsers);
adminRouter.get('/users/:id', getUserDetails);
adminRouter.patch('/users/:id', changeUserRole);

adminRouter.get('/listings', listingsController.getAdminListings);
adminRouter.patch('/listings/:id/status', listingsController.patchListingStatus);
adminRouter.patch('/listings/:id/feature', listingsController.patchListingFeatured);

adminRouter.get('/categories', categoriesController.getAdminCategories);
adminRouter.post('/categories', categoriesController.postCategory);
adminRouter.patch('/categories/:id', categoriesController.patchCategory);
adminRouter.delete('/categories/:id', categoriesController.removeCategory);

adminRouter.get('/orders', ordersController.getAdminOrders);
adminRouter.patch('/orders/:id/status', ordersController.patchOrderStatus);

adminRouter.get('/reviews', reviewsController.getAdminReviews);
adminRouter.delete('/reviews/:id', reviewsController.removeReview);
