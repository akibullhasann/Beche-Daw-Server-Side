import { Router } from "express";
import { availabilityRouter } from "../modules/availability/availability.route.ts";


export const router = Router()

router.use('/availability', availabilityRouter)