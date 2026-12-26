import type { Request, Response } from "express";
import { askAssistant } from "./aiAssistant.service.ts";

const postChat = async (req: Request, res: Response) => {
  try {
    const result = await askAssistant(res.locals.user.id, req.body ?? {});
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ data: { reply: result.reply, listings: result.listings } });
  } catch (error) {
    // Log only the reason, never the chat messages.
    console.error("Assistant failed:", error instanceof Error ? error.message : error);
    res.status(502).json({
      error: "Assistant is unavailable right now. Please try again.",
    });
  }
};

export default { postChat };
