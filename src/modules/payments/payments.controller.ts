import type { Request, Response } from "express";
// payments.controller.ts
import paymentsService from "./payments.service.ts";

const getAllPayments = async (req: Request, res: Response) => {
    const payments = await paymentsService.loadAllPayments();
    res.send({ data: payments });
}

export default{
    getAllPayments
}