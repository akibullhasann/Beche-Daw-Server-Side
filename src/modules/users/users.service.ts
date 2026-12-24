import { ObjectId } from "mongodb";
import {
  usersCollection,
  type ProfileDto,
  type UserDocument,
} from "./users.model.ts";

function toProfileDto(user: UserDocument): ProfileDto {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    address: user.address ?? "",
    role: user.role ?? "user",
    sellerStatus: user.sellerStatus ?? null,
    profileImage: user.profileImage ?? null,
  };
}

export const loadProfile = async (userId: string): Promise<ProfileDto | null> => {
  if (!ObjectId.isValid(userId)) return null;
  const user = await usersCollection.findOne(
    { _id: new ObjectId(userId) },
    {
      projection: {
        name: 1,
        email: 1,
        phone: 1,
        address: 1,
        role: 1,
        sellerStatus: 1,
        profileImage: 1,
      },
    }
  );
  return user ? toProfileDto(user) : null;
};

export type UpdateProfileResult =
  | { ok: true; profile: ProfileDto }
  | { ok: false; status: 400 | 404; error: string };

// Only name, phone, address and photo are editable here — never role, sellerStatus, email, etc.
export const updateProfile = async (
  userId: string,
  input: {
    name?: unknown;
    phone?: unknown;
    address?: unknown;
    profileImage?: unknown;
  }
): Promise<UpdateProfileResult> => {
  if (!ObjectId.isValid(userId)) {
    return { ok: false, status: 400, error: "Invalid user id." };
  }

  const set: Partial<Pick<UserDocument, "name" | "phone" | "address" | "profileImage">> = {};

  if (input.name !== undefined) {
    if (typeof input.name !== "string") {
      return { ok: false, status: 400, error: "Name must be text." };
    }
    const name = input.name.trim();
    if (name.length < 2 || name.length > 100) {
      return {
        ok: false,
        status: 400,
        error: "Name must be between 2 and 100 characters.",
      };
    }
    set.name = name;
  }

  if (input.phone !== undefined) {
    if (typeof input.phone !== "string") {
      return { ok: false, status: 400, error: "Phone number must be text." };
    }
    const phone = input.phone.trim();
    if (phone === "") {
      set.phone = null;
    } else {
      if (!/^\+?[0-9\s()-]{7,25}$/.test(phone)) {
        return {
          ok: false,
          status: 400,
          error: "Enter a valid phone number (digits, spaces, +, - or brackets).",
        };
      }
      const digits = phone.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 15) {
        return {
          ok: false,
          status: 400,
          error: "Phone number must contain 7 to 15 digits.",
        };
      }
      set.phone = phone;
    }
  }

  if (input.address !== undefined) {
    if (typeof input.address !== "string") {
      return { ok: false, status: 400, error: "Address must be text." };
    }
    const address = input.address.trim();
    if (address.length > 300) {
      return {
        ok: false,
        status: 400,
        error: "Address must be 300 characters or fewer.",
      };
    }
    set.address = address || null;
  }

  if (input.profileImage !== undefined) {
    if (typeof input.profileImage !== "string") {
      return { ok: false, status: 400, error: "Profile photo must be text." };
    }
    const image = input.profileImage.trim();
    if (image === "") {
      set.profileImage = null;
    } else {
      if (image.length > 1000) {
        return { ok: false, status: 400, error: "Profile photo URL is too long." };
      }
      let validUrl = false;
      try {
        const parsed = new URL(image);
        validUrl = parsed.protocol === "https:";
      } catch {
        validUrl = false;
      }
      if (!validUrl) {
        return {
          ok: false,
          status: 400,
          error: "Profile photo must be a valid HTTPS image URL.",
        };
      }
      set.profileImage = image;
    }
  }

  if (Object.keys(set).length === 0) {
    return {
      ok: false,
      status: 400,
      error: "Provide a name, phone number, or profile photo to update.",
    };
  }

  const updated = await usersCollection.findOneAndUpdate(
    { _id: new ObjectId(userId) },
    { $set: set },
    {
      returnDocument: "after",
      projection: {
        name: 1,
        email: 1,
        phone: 1,
        address: 1,
        role: 1,
        sellerStatus: 1,
        profileImage: 1,
      },
    }
  );

  if (!updated) {
    return { ok: false, status: 404, error: "User not found." };
  }

  return { ok: true, profile: toProfileDto(updated) };
};
