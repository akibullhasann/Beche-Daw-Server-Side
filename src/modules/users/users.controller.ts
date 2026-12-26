import type { Request, Response } from "express";
import { loadProfile, updateProfile } from "./users.service.ts";

const getMyProfile = async (_req: Request, res: Response) => {
  try {
    const userId = (res.locals.user as { id?: string } | undefined)?.id;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const profile = await loadProfile(userId);
    if (!profile) {
      res.status(404).json({ error: "User not found." });
      return;
    }

    res.json({ success: true, data: { user: profile } });
  } catch (error) {
    console.error("Could not load profile", error);
    res.status(500).json({ error: "Could not load your profile." });
  }
};

const patchMyProfile = async (req: Request, res: Response) => {
  try {
    const userId = (res.locals.user as { id?: string } | undefined)?.id;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = await updateProfile(userId, {
      name: body.name,
      phone: body.phone,
      address: body.address,
      profileImage: body.profileImage,
      businessName: body.businessName,
      businessDescription: body.businessDescription,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({
      success: true,
      message: "Profile updated",
      data: { user: result.profile },
    });
  } catch (error) {
    console.error("Could not update profile", error);
    res.status(500).json({ error: "Could not update your profile." });
  }
};

export default {
  getMyProfile,
  patchMyProfile,
};
