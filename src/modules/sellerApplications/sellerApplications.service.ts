import { ObjectId } from "mongodb";
import { usersCollection } from "../users/users.model.ts";
import {
  sellerApplicationsCollection,
  type SellerApplicationDocument,
} from "./sellerApplications.model.ts";

const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 1000;

export type SubmitApplicationResult =
  | { ok: true; application: SellerApplicationDocument }
  | { ok: false; status: 400 | 409; error: string };

// A buyer applies to become a seller. Only an admin can approve it later.
export const submitApplication = async (
  userId: string,
  input: {
    businessName?: unknown;
    businessDescription?: unknown;
    nidOrDocument?: unknown;
  }
): Promise<SubmitApplicationResult> => {
  const businessName =
    typeof input.businessName === "string" ? input.businessName.trim() : "";
  const businessDescription =
    typeof input.businessDescription === "string"
      ? input.businessDescription.trim()
      : "";
  // Optional photo link from our ImgBB upload.
  const nidOrDocument = input.nidOrDocument || null;

  if (!businessName || businessName.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Business name is required (up to ${MAX_NAME_LENGTH} characters).`,
    };
  }
  if (
    !businessDescription ||
    businessDescription.length > MAX_DESCRIPTION_LENGTH
  ) {
    return {
      ok: false,
      status: 400,
      error: `Business description is required (up to ${MAX_DESCRIPTION_LENGTH} characters).`,
    };
  }

  if (
    nidOrDocument !== null &&
    (typeof nidOrDocument !== "string" ||
      nidOrDocument.length > 1000 ||
      !nidOrDocument.startsWith("https://i.ibb.co/"))
  ) {
    return { ok: false, status: 400, error: "Upload the NID photo again." };
  }

  // The filter and the update run as one step, so two quick clicks cannot
  // create two pending applications.
  const updated = await usersCollection.updateOne(
    {
      _id: new ObjectId(userId),
      role: "user",
      sellerStatus: { $ne: "pending" },
    },
    {
      $set: {
        sellerStatus: "pending",
        businessName,
        businessDescription,
        nidOrDocument,
      },
    }
  );
  if (updated.matchedCount === 0) {
    return {
      ok: false,
      status: 409,
      error:
        "Only buyer accounts without a pending application can apply.",
    };
  }

  const application: SellerApplicationDocument = {
    _id: new ObjectId(),
    userId: new ObjectId(userId),
    businessName,
    businessDescription,
    nidOrDocument,
    status: "pending",
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date(),
  };
  await sellerApplicationsCollection.insertOne(application);

  return { ok: true, application };
};
