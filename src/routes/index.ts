import { Router } from "express";
import { availabilityRouter } from "../modules/availability/availability.route.ts";
import { listingsRouter } from "../modules/listings/listings.route.ts";


export const router = Router()

router.use('/availability', availabilityRouter)
router.use('/listings', listingsRouter)