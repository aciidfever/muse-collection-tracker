// Comments on interview.html. Works the same way as library-comments.js.
import { getUserId } from "../lib/clerk.js";
import { ensureInterviewTables, isAdmin } from "../lib/interviews.js";
import { tellOwner } from "../lib/comment-alerts.js";

const bad = (error, status = 400) => Response.json({ error }, { status });
const signedIn = async request => { try { return await getUserId(request); } catch { return null; } };
const exists = (env, id) => env.DB.prepare("SELECT id, title FROM interviews WHERE id = ?").bind(id).first();

export async function onRequestGet({ request, env }) {
  try {
    await ensureInterviewTables(env);
    const id = Number(new URL(request.url).searchParams.get("interview_id")) || 0;
    if (!await exists(env, id)) return bad("Interview not found.", 404);

    const viewer = await signedIn(request);

    const result = await env.DB.prepare(`
      SELECT c.id, c.user_id, c.content, c.created_at,
        CASE WHEN p.is_public = 1 THEN p.username END AS username,
        CASE WHEN p.is_public = 1 THEN p.display_name END AS display_name,
        CASE WHEN p.is_public = 1 THEN p.avatar_url END AS avatar_url
      FROM interview_comments c
      LEFT JOIN user_profiles p ON p.user_id = c.user_id
      WHERE c.interview_id = ?
      ORDER BY c.created_at DESC, c.id DESC
    `).bind(id).all();

    return Response.json({
      comments: (result.results || []).map(({ user_id, ...comment }) => ({
        ...comment,
        can_delete: Boolean(viewer) && (viewer === user_id || isAdmin(viewer))
      }))
    });
  } catch (error) {
    console.error("INTERVIEW COMMENTS GET ERROR:", error);
    return bad("Could not load comments.", 500);
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  try {
    const userId = await signedIn(request);
    if (!userId) return bad("Please sign in first.", 401);

    let body;
    try { body = await request.json(); } catch { return bad("Invalid request body."); }

    const id = Number(body?.interview_id) || 0;
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    if (!content || content.length > 500) return bad("Comments must be between 1 and 500 characters.");

    await ensureInterviewTables(env);
    const interview = await exists(env, id);
    if (!interview) return bad("Interview not found.", 404);

    const profile = await env.DB.prepare("SELECT user_id FROM user_profiles WHERE user_id = ?").bind(userId).first();
    if (!profile) return bad("Please set up your Muse Archive profile before commenting.", 403);

    await env.DB.prepare("INSERT INTO interview_comments (interview_id, user_id, content) VALUES (?, ?, ?)")
      .bind(id, userId, content).run();
    waitUntil(tellOwner(env, userId, { kind: "interview", name: interview.title, text: content, url: `/interview.html?id=${id}` }));
    return Response.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error("INTERVIEW COMMENTS POST ERROR:", error);
    return bad("Could not post your comment.", 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const userId = await signedIn(request);
    if (!userId) return bad("Please sign in first.", 401);

    await ensureInterviewTables(env);
    const id = Number(new URL(request.url).searchParams.get("id")) || 0;
    const comment = await env.DB.prepare("SELECT user_id FROM interview_comments WHERE id = ?").bind(id).first();
    if (!comment) return bad("Comment not found.", 404);
    if (comment.user_id !== userId && !isAdmin(userId)) return bad("You cannot delete this comment.", 403);

    await env.DB.prepare("DELETE FROM interview_comments WHERE id = ?").bind(id).run();
    return Response.json({ success: true });
  } catch (error) {
    console.error("INTERVIEW COMMENTS DELETE ERROR:", error);
    return bad("Could not delete comment.", 500);
  }
}
