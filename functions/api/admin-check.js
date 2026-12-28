import { getUserId } from "../lib/clerk.js";
import { isAdmin, isOwner } from "../lib/admins.js";

// tells the pages whether the signed-in member is an admin (site-admin.js)
export async function onRequestGet({ request }) {
  let userId = null;
  try { userId = await getUserId(request); } catch {}
  return Response.json({ admin: isAdmin(userId), owner: isOwner(userId) }, { headers: { "Cache-Control": "no-store" } });
}
