import express from 'express';
import { requireApprovedSeller } from '../../middlewares/require-approved-seller.ts';
import listingsController from './listings.controller.ts';

export const listingsRouter = express.Router();

listingsRouter.use(express.json());
listingsRouter.get('/', listingsController.getListings);
listingsRouter.get('/mine', requireApprovedSeller, listingsController.getMyListings);
listingsRouter.get('/:id', listingsController.getListing);
listingsRouter.post('/', requireApprovedSeller, listingsController.postListing);
listingsRouter.patch('/:id', requireApprovedSeller, listingsController.patchListing);
listingsRouter.delete('/:id', requireApprovedSeller, listingsController.removeListing);