import { ApiError, ok, route } from "@/server/http";
import { adminDb } from "@/server/firebase-admin";
import { prepareWhatsAppStatus, publishInstagram } from "@/server/services/growth";

export const maxDuration = 90;
export const POST = route<{ id: string }>({ roles: ["admin"], rpm: 6 }, async ({ params }) => {
  const post = (await adminDb().collection("socialPosts").doc(params.id).get()).data();
  if (!post) throw new ApiError(404, "NOT_FOUND", "Post not found.");
  if (post.platform === "whatsapp_status") return ok(await prepareWhatsAppStatus(post.campaignId));
  return ok(await publishInstagram(post.campaignId, post.platform === "instagram_story" ? "story" : "feed"));
});
