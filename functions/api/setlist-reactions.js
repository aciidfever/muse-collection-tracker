// Emoji reactions on shared setlists. Works the same way as photo-reactions.js.
// GET ?setlist_id=ID, GET ?setlist_id=ID&reactors=1 (admins only), POST { setlist_id, emoji } turns a reaction on or off
import { isAdmin } from "../lib/admins.js";
import { validEmoji } from "../lib/emoji.js";
import { answer, cleanId, closed, ensureTables, fail, viewer, visible } from "../lib/setlists.js";

const MAX_REACTIONS = 8;

async function listReactions(env, id, userId) {
  const rows = (await env.DB.prepare(`
    SELECT emoji, COUNT(*) AS total, MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS mine
    FROM setlist_reactions WHERE setlist_id = ? GROUP BY emoji ORDER BY MIN(rowid)`).bind(userId || "", id).all()).results || [];
  return rows.map(row => ({ emoji: row.emoji, count: row.total, mine: Boolean(row.mine) }));
}

export async function onRequestGet({ request, env }) {
  try {
    const userId = await viewer(request);
    const stop = closed(userId);
    if (stop) return stop;
    await ensureTables(env);
    const query = new URL(request.url).searchParams, id = cleanId(query.get("setlist_id"));
    if (!await visible(env, id, userId)) return fail("That setlist could not be found.", 404);

    if (query.has("reactors")) {
      if (!isAdmin(userId)) return fail("Only admins can see who reacted.", 403);
      const rows = (await env.DB.prepare(`
        SELECT r.emoji, up.username, up.display_name, up.avatar_url FROM setlist_reactions r
        LEFT JOIN user_profiles up ON up.user_id = r.user_id WHERE r.setlist_id = ? ORDER BY r.rowid LIMIT 500`).bind(id).all()).results || [];
      const groups = [];
      for (const row of rows) {
        let group = groups.find(g => g.emoji === row.emoji);
        if (!group) groups.push(group = { emoji: row.emoji, users: [] });
        group.users.push({ username: row.username || "member", display_name: row.display_name || row.username || "Member", avatar_url: row.avatar_url || "" });
      }
      return answer({ groups });
    }
    return answer({ reactions: await listReactions(env, id, userId), can_see_reactors: isAdmin(userId) });
  } catch (error) {
    console.error("Setlist reactions error:", error);
    return fail("Could not load the reactions.", 500);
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
    const id = cleanId(body.setlist_id), emoji = validEmoji(body.emoji);
    if (!emoji) return fail("Pick a single emoji.");
    if (!await visible(env, id, userId)) return fail("That setlist could not be found.", 404);

    const removed = await env.DB.prepare("DELETE FROM setlist_reactions WHERE setlist_id = ? AND user_id = ? AND emoji = ?").bind(id, userId, emoji).run();
    if (!removed.meta.changes) {
      const mine = await env.DB.prepare("SELECT COUNT(*) AS total FROM setlist_reactions WHERE setlist_id = ? AND user_id = ?").bind(id, userId).first();
      if (Number(mine?.total || 0) >= MAX_REACTIONS) return fail(`You can add up to ${MAX_REACTIONS} reactions to one setlist.`);
      await env.DB.prepare("INSERT OR IGNORE INTO setlist_reactions (setlist_id, user_id, emoji) VALUES (?, ?, ?)").bind(id, userId, emoji).run();
    }
    return answer({ success: true, reactions: await listReactions(env, id, userId) });
  } catch (error) {
    console.error("Setlist reaction error:", error);
    return fail("Could not save your reaction. Please try again.", 500);
  }
}
