import { NextResponse } from "next/server";
import { adminDb } from "@/server/firebase-admin";
import { rawRoute } from "@/server/http";

/** Serves a campaign creative stored in Firestore when Cloudinary isn't configured (public, immutable). */
export const GET = rawRoute<{ id: string; asset: string }>(async ({ params }) => {
  if (!/^[A-Za-z0-9]+$/.test(params.id) || !/^(feed|status)-v\d{1,3}$/.test(params.asset)) return new NextResponse("Not found", { status: 404 });
  const d = (await adminDb().collection("campaigns").doc(params.id).collection("assets").doc(params.asset).get()).data();
  if (!d) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(Buffer.from(d.data, "base64"), { headers: { "content-type": d.contentType, "cache-control": "public, max-age=31536000, immutable" } });
});
