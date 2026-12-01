/** Prints WhatsApp Status jobs and the relay's last heartbeat (useful when debugging the WAHA relay). */
import { initAdmin, services } from "./admin";
const { db } = services(initAdmin());
const posts = await db.collection("socialPosts").where("platform", "==", "whatsapp_status").get();
for (const d of posts.docs) { const x = d.data(); console.log(d.id, x.status, "attempts", x.attempts, "|", x.error ?? ""); }
const s = (await db.collection("integrationStatus").doc("whatsapp").get()).data();
console.log("relay heartbeat:", s?.lastResult, s?.sessionStatus, s?.wahaVersion, s?.engine, s?.relayId, s?.connectedNumberMasked ?? "no number linked");
process.exit(0);
