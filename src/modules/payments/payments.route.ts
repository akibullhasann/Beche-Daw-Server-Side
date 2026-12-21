
import { Router } from "express";

import paymentsController from "./payments.controller.ts";

export const paymentRouter = Router();

paymentRouter.get('/', paymentsController.getAllPayments);