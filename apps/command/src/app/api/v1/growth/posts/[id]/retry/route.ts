import { ApiError, ok, route } from "@/server/http";
import { adminDb } from "@/server/firebase-admin";
import { publishInstagram } from "@/server/services/growth";
import { retryJob } from "@/server/services/whatsapp";

export const maxDuration = 90;
export const POST = route<{ id: string }>({ roles: ["admin"], rpm: 6 }, async ({ params }) => {
  const post = (await adminDb().collection("socialPosts").doc(params.id).get()).data();
  if (!post) throw new ApiError(404, "NOT_FOUND", "Post not found.");
  if (post.platform === "instagram" || post.platform === "instagram_story") return ok(await publishInstagram(post.campaignId, post.platform === "instagram_story" ? "story" : "feed"));
  if (!(await retryJob(params.id))) throw new ApiError(409, "NOT_RETRYABLE", "Only failed or expired WhatsApp jobs can be retried.");
  return ok({ status: "QUEUED" });
});
