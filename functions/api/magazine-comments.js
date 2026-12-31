// Comments on magazine.html. Works the same way as interview-comments.js.
import { getUserId } from "../lib/clerk.js";
import { isAdmin } from "../lib/interviews.js";
import { magazineName, tellOwner } from "../lib/comment-alerts.js";

const bad = (error, status = 400) => Response.json({ error }, { status });
const signedIn = async request => { try { return await getUserId(request); } catch { return null; } };
// magazine ids come from /magazines.js and look like record-collector-1999-12-showbiz-personalities
const magazineId = value => typeof value === "string" && value.length <= 200 && /^[a-z0-9]+(-[a-z0-9]+)+$/.test(value) ? value : null;

export const ensureTable = env => env.DB.batch([
  env.DB.prepare(`CREATE TABLE IF NOT EXISTS magazine_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    magazine_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`),
  env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_magazine_comments ON magazine_comments (magazine_id)")
]);

export async function onRequestGet({ request, env }) {
  try {
    await ensureTable(env);
    const id = magazineId(new URL(request.url).searchParams.get("magazine_id"));
    if (!id) return bad("Magazine not found.", 404);

    const viewer = await signedIn(request);

    const result = await env.DB.prepare(`
      SELECT c.id, c.user_id, c.content, c.created_at,
        CASE WHEN p.is_public = 1 THEN p.username END AS username,
        CASE WHEN p.is_public = 1 THEN p.display_name END AS display_name,
        CASE WHEN p.is_public = 1 THEN p.avatar_url END AS avatar_url
      FROM magazine_comments c
      LEFT JOIN user_profiles p ON p.user_id = c.user_id
      WHERE c.magazine_id = ?
      ORDER BY c.created_at DESC, c.id DESC
    `).bind(id).all();

    return Response.json({
      comments: (result.results || []).map(({ user_id, ...comment }) => ({
        ...comment,
        can_delete: Boolean(viewer) && (viewer === user_id || isAdmin(viewer))
      }))
    });
  } catch (error) {
    console.error("MAGAZINE COMMENTS GET ERROR:", error);
    return bad("Could not load comments.", 500);
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  try {
    const userId = await signedIn(request);
    if (!userId) return bad("Please sign in first.", 401);

    let body;
    try { body = await request.json(); } catch { return bad("Invalid request body."); }

    const id = magazineId(body?.magazine_id);
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    if (!content || content.length > 500) return bad("Comments must be between 1 and 500 characters.");

    await ensureTable(env);
    if (!id) return bad("Magazine not found.", 404);

    const profile = await env.DB.prepare("SELECT user_id FROM user_profiles WHERE user_id = ?").bind(userId).first();
    if (!profile) return bad("Please set up your Muse Archive profile before commenting.", 403);

    await env.DB.prepare("INSERT INTO magazine_comments (magazine_id, user_id, content) VALUES (?, ?, ?)")
      .bind(id, userId, content).run();
    waitUntil(tellOwner(env, userId, { kind: "magazine", name: magazineName(id), text: content, url: `/magazine.html?id=${encodeURIComponent(id)}` }));
    return Response.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error("MAGAZINE COMMENTS POST ERROR:", error);
    return bad("Could not post your comment.", 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const userId = await signedIn(request);
    if (!userId) return bad("Please sign in first.", 401);

    await ensureTable(env);
    const id = Number(new URL(request.url).searchParams.get("id")) || 0;
    const comment = await env.DB.prepare("SELECT user_id FROM magazine_comments WHERE id = ?").bind(id).first();
    if (!comment) return bad("Comment not found.", 404);
    if (comment.user_id !== userId && !isAdmin(userId)) return bad("You cannot delete this comment.", 403);

    await env.DB.prepare("DELETE FROM magazine_comments WHERE id = ?").bind(id).run();
    return Response.json({ success: true });
  } catch (error) {
    console.error("MAGAZINE COMMENTS DELETE ERROR:", error);
    return bad("Could not delete comment.", 500);
  }
}
