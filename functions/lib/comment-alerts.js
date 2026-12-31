// Tells the owner (and nobody else, not even the other admins) about new comments on photos, interviews and magazines.
// It goes to the devices where the owner turned notifications on, and never stops a comment from being posted.
import { OWNER_ID } from "./admins.js";
import { notifyUser } from "./push.js";

// "record-collector-1999-12-showbiz" -> "Record Collector, 1999"
export function magazineName(id) {
  const [, name, year] = String(id).match(/^(.+?)-((?:19|20)\d{2})(?:-|$)/) || [null, id, ""];
  return name.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ") + (year ? `, ${year}` : "");
}

export async function tellOwner(env, userId, { kind, name, text, url }) {
  try {
    if (!userId || userId === OWNER_ID) return;   // not for your own comments
    const profile = await env.DB.prepare("SELECT username, display_name FROM user_profiles WHERE user_id = ?").bind(userId).first();
    const who = (profile && (profile.display_name || profile.username)) || "Someone";
    const short = [...String(text).replace(/\s+/g, " ").trim()];
    await notifyUser(env, OWNER_ID, {
      title: `New ${kind} comment`,
      body: `${who}${name ? ` on ${name}` : ""}: ${short.length > 120 ? short.slice(0, 119).join("") + "…" : short.join("")}`,
      url
    });
  } catch (error) {
    console.error("Could not tell the owner about a comment:", error);
  }
}
