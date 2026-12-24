import express, { Router } from 'express';
import { requireAdmin } from '../../middlewares/require-admin.ts';
import listingsController from '../listings/listings.controller.ts';
import { changeUserRole, getAllUsers } from './admin.controller.ts';

export const adminRouter = Router();

adminRouter.use(requireAdmin);
adminRouter.use(express.json());

adminRouter.get('/users', getAllUsers);
adminRouter.patch('/users/:id', changeUserRole);

adminRouter.get('/listings', listingsController.getAdminListings);
adminRouter.patch('/listings/:id/status', listingsController.patchListingStatus);
adminRouter.patch('/listings/:id/feature', listingsController.patchListingFeatured);
