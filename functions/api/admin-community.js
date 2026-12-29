// Admin panel: posts and replies that were deleted, and threads that were deleted (archived). Admins can restore them.
// GET  -> { deleted: [...], threads: [...] }
// POST { action: "restore", id }        -> brings back a post or reply (with the replies that were deleted along with it)
// POST { action: "restorethread", id }  -> brings back an archived thread
import { getUserId } from "../lib/clerk.js";
import { isAdmin } from "../lib/admins.js";
import { ensureTables } from "../lib/community-db.js";

const fail = (message, status = 400) => Response.json({ error: message }, { status });

async function adminOnly(request) {
  let userId;
  try { userId = await getUserId(request); } catch (error) { return null; }
  return isAdmin(userId) ? userId : null;
}

export async function onRequestGet({ request, env }) {
  try {
    if (!(await adminOnly(request))) return fail("Admins only.", 403);
    await ensureTables(env);

    const rows = (await env.DB.prepare(`
      SELECT p.id, p.thread_id, p.parent_id, p.body, p.card_refs, p.created_at, p.deleted_at,
             p.user_id, a.username AS author, a.display_name AS author_name,
             p.deleted_by, d.username AS remover, d.display_name AS remover_name,
             t.title AS thread_title, t.archived_at AS thread_archived,
             par.deleted_at AS parent_deleted_at
      FROM community_posts p
      LEFT JOIN user_profiles a ON a.user_id = p.user_id
      LEFT JOIN user_profiles d ON d.user_id = p.deleted_by
      LEFT JOIN community_threads t ON t.id = p.thread_id
      LEFT JOIN community_posts par ON par.id = p.parent_id
      WHERE p.deleted_at IS NOT NULL
      ORDER BY p.deleted_at DESC, p.id DESC
      LIMIT 400
    `).all()).results || [];

    // replies that were deleted together with their post are shown under that post's restore, not on their own
    const deleted = rows
      .filter(row => !(row.parent_id && row.parent_deleted_at && row.parent_deleted_at === row.deleted_at))
      .slice(0, 200)
      .map(row => ({
        id: row.id,
        kind: row.parent_id ? "reply" : "post",
        parent_id: row.parent_id || null,
        parent_deleted: Boolean(row.parent_id && row.parent_deleted_at),
        thread_id: row.thread_id || null,
        thread_title: row.thread_title || null,
        body: row.body,
        has_cards: Boolean(row.card_refs),
        created_at: row.created_at,
        deleted_at: row.deleted_at,
        author: row.author || "member",
        author_name: row.author_name || row.author || "Member",
        deleted_by_self: row.deleted_by === row.user_id,
        remover: row.remover || "an admin",
        remover_name: row.remover_name || row.remover || "an admin",
        replies_deleted_with: rows.filter(r => r.parent_id === row.id && r.deleted_at === row.deleted_at).length
      }));

    const threads = (await env.DB.prepare(`
      SELECT t.id, t.title, t.description, t.archived_at, d.username AS remover, d.display_name AS remover_name,
             (SELECT COUNT(*) FROM community_posts p WHERE p.thread_id = t.id AND p.deleted_at IS NULL) AS post_count
      FROM community_threads t LEFT JOIN user_profiles d ON d.user_id = t.archived_by
      WHERE t.archived_at IS NOT NULL
      ORDER BY t.archived_at DESC LIMIT 100
    `).all()).results || [];

    return Response.json({ deleted, threads }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin community load error:", error);
    return fail("Could not load the community admin right now.", 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    if (!(await adminOnly(request))) return fail("Admins only.", 403);
    await ensureTables(env);

    const body = await request.json().catch(() => ({}));
    const id = Math.floor(Number(body.id));
    if (!(id > 0)) return fail("Nothing to restore.");

    if (body.action === "restorethread") {
      const result = await env.DB.prepare("UPDATE community_threads SET archived_at = NULL, archived_by = NULL WHERE id = ? AND archived_at IS NOT NULL").bind(id).run();
      if (!result.meta?.changes) return fail("That thread is not archived.", 404);
      return Response.json({ success: true });
    }

    if (body.action === "restore") {
      const post = await env.DB.prepare("SELECT id, parent_id, deleted_at FROM community_posts WHERE id = ? AND deleted_at IS NOT NULL").bind(id).first();
      if (!post) return fail("That post is not deleted.", 404);

      if (post.parent_id) {
        const parent = await env.DB.prepare("SELECT deleted_at FROM community_posts WHERE id = ?").bind(post.parent_id).first();
        if (parent?.deleted_at) return fail("The post this reply belongs to is deleted too. Restore that post first.", 409);
      }

      await env.DB.prepare("UPDATE community_posts SET deleted_at = NULL, deleted_by = NULL WHERE id = ? OR (parent_id = ? AND deleted_at = ?)").bind(id, id, post.deleted_at).run();
      return Response.json({ success: true });
    }

    return fail("Unknown request.");
  } catch (error) {
    console.error("Admin community save error:", error);
    return fail("Could not do that right now.", 500);
  }
}
