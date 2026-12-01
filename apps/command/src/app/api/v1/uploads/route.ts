import { z } from "zod";
import sharp from "sharp";
import { ApiError, body, ok, route } from "@/server/http";
import { configured } from "@/server/env";
import { uploadImage } from "@/server/integrations/cloudinary";

const Input = z.object({ purpose: z.enum(["service-photo", "service-evidence"]), base64: z.string().min(100).max(4_000_000) });

/** Accepts a customer/technician photo, re-encodes it (strips metadata, caps size) and stores it on Cloudinary. */
export const POST = route({ rpm: 10 }, async ({ req, caller }) => {
  const { purpose, base64 } = await body(req, Input);
  if (!configured.cloudinary()) throw new ApiError(503, "UPLOADS_NOT_CONFIGURED", "Photo uploads aren't configured yet. You can continue without a photo.");
  let jpg: Buffer;
  try {
    jpg = await sharp(Buffer.from(base64, "base64")).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
  } catch {
    throw new ApiError(422, "INVALID_IMAGE", "That file isn't a supported image.");
  }
  const up = await uploadImage(jpg, { folder: `purora/${purpose}`, publicId: `${caller.uid}-${Date.now()}`, overwrite: false });
  return ok({ url: up.url }, 201);
});
