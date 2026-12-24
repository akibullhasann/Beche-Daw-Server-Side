import type { Request, Response } from "express";
import { submitApplication } from "./sellerApplications.service.ts";

const postApplication = async (req: Request, res: Response) => {
  try {
    // userId comes from verified auth middleware, never from req.body.
    const result = await submitApplication(res.locals.user.id, req.body ?? {});
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({
      success: true,
      message: "Seller application submitted",
      data: { application: result.application },
    });
  } catch (error) {
    console.error("Could not submit seller application", error);
    res.status(500).json({ error: "Could not submit your application." });
  }
};

export default { postApplication };
