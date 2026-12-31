// Comments on shared setlists. Works the same way as photo-comments.js.
// GET ?setlist_id=ID, POST { setlist_id, content }, DELETE ?id=COMMENT
import { isAdmin } from "../lib/admins.js";
import { answer, cleanId, closed, ensureTables, fail, viewer, visible } from "../lib/setlists.js";

export async function onRequestGet({ request, env }) {
  try {
    const userId = await viewer(request);
    const stop = closed(userId);
    if (stop) return stop;
    await ensureTables(env);
    const id = cleanId(new URL(request.url).searchParams.get("setlist_id"));
    if (!await visible(env, id, userId)) return fail("That setlist could not be found.", 404);
    const rows = (await env.DB.prepare(`
      SELECT c.id, c.user_id, c.content, c.created_at, CASE WHEN up.is_public = 1 THEN up.username END AS username,
        CASE WHEN up.is_public = 1 THEN up.display_name END AS display_name, CASE WHEN up.is_public = 1 THEN up.avatar_url END AS avatar_url
      FROM setlist_comments c LEFT JOIN user_profiles up ON up.user_id = c.user_id WHERE c.setlist_id = ? ORDER BY c.id DESC`).bind(id).all()).results || [];
    return answer({ comments: rows.map(({ user_id, ...comment }) => ({ ...comment, can_delete: Boolean(userId) && (user_id === userId || isAdmin(userId)) })) });
  } catch (error) {
    console.error("Setlist comments error:", error);
    return fail("Could not load comments.", 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const userId = await viewer(request);
    const stop = closed(userId);
    if (stop) return stop;
    if (!userId) return fail("Please sign in first.", 401);
    await ensureTables(env);
    const body = await request.json().catch(() => null) || {};
    const id = cleanId(body.setlist_id), content = typeof body.content === "string" ? body.content.trim() : "";
    if (!content || content.length > 500) return fail("Comments must be between 1 and 500 characters.");
    if (!await visible(env, id, userId)) return fail("That setlist could not be found.", 404);
    if (!await env.DB.prepare("SELECT user_id FROM user_profiles WHERE user_id = ?").bind(userId).first()) return fail("Please set up your Muse Archive profile before commenting.", 403);
    await env.DB.prepare("INSERT INTO setlist_comments (setlist_id, user_id, content) VALUES (?, ?, ?)").bind(id, userId, content).run();
    return answer({ success: true }, 201);
  } catch (error) {
    console.error("Setlist comment error:", error);
    return fail("Could not post your comment.", 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const userId = await viewer(request);
    const stop = closed(userId);
    if (stop) return stop;
    if (!userId) return fail("Please sign in first.", 401);
    await ensureTables(env);
    const id = cleanId(new URL(request.url).searchParams.get("id"));
    const removed = await env.DB.prepare(`DELETE FROM setlist_comments WHERE id = ? ${isAdmin(userId) ? "" : "AND user_id = ?"}`).bind(...(isAdmin(userId) ? [id] : [id, userId])).run();
    return removed.meta.changes ? answer({ success: true }) : fail("Comment not found.", 404);
  } catch (error) {
    console.error("Setlist comment delete error:", error);
    return fail("Could not delete comment.", 500);
  }
}
