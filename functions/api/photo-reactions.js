// Emoji reactions on gallery photos (photo.html), like the ones on community posts.
//
// GET  ?photo_id=ID             -> the reactions on a photo
// GET  ?photo_id=ID&reactors=1  -> who reacted (admins only)
// POST { photo_id, emoji }      -> turn a reaction on or off
//
// The table is made the first time this runs, so there is no SQL to run.
import { getUserId } from "../lib/clerk.js";
import { isAdmin } from "../lib/admins.js";
import { validEmoji } from "../lib/emoji.js";

const MAX_REACTIONS_PER_PHOTO = 8;
const fail = (message, status = 400) => Response.json({ error: message }, { status });
const answer = data => Response.json(data, { headers: { "Cache-Control": "no-store" } });
const cleanId = value => { const id = Number(value); return Number.isSafeInteger(id) && id > 0 ? id : 0; };

let tableReady = false;
async function ensureTable(env) {
  if (tableReady) return;
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS photo_reactions (
      photo_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      emoji TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (photo_id, user_id, emoji)
    )
  `).run();
  tableReady = true;
}

// the signed-in member, or null for a guest who is only looking
async function optionalUser(request) {
  if (!request.headers.get("Authorization")) return null;
  try { return await getUserId(request); } catch (error) { return null; }
}

async function listReactions(env, photoId, viewerId) {
  const rows = (await env.DB.prepare(`
    SELECT emoji, COUNT(*) AS total, MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS mine
    FROM photo_reactions WHERE photo_id = ? GROUP BY emoji ORDER BY MIN(rowid) ASC
  `).bind(viewerId || "", photoId).all()).results || [];
  return rows.map(row => ({ emoji: row.emoji, count: row.total, mine: Boolean(row.mine) }));
}

export async function onRequestGet({ request, env }) {
  try {
    await ensureTable(env);
    const url = new URL(request.url);
    const photoId = cleanId(url.searchParams.get("photo_id"));
    if (!photoId) return fail("That photo could not be found.", 404);
    const viewerId = await optionalUser(request);
    const admin = isAdmin(viewerId);

    // WHO REACTED (admins only)
    if (url.searchParams.get("reactors")) {
      if (!viewerId) return fail("Please sign in first.", 401);
      if (!admin) return fail("Only admins can see who reacted.", 403);

      const rows = (await env.DB.prepare(`
        SELECT r.emoji, up.username, up.display_name, up.avatar_url
        FROM photo_reactions r LEFT JOIN user_profiles up ON up.user_id = r.user_id
        WHERE r.photo_id = ? ORDER BY r.rowid ASC LIMIT 500
      `).bind(photoId).all()).results || [];

      const groups = [];
      for (const row of rows) {
        let group = groups.find(g => g.emoji === row.emoji);
        if (!group) groups.push(group = { emoji: row.emoji, users: [] });
        group.users.push({ username: row.username || "member", display_name: row.display_name || row.username || "Member", avatar_url: row.avatar_url || "" });
      }
      return answer({ groups });
    }

    return answer({ reactions: await listReactions(env, photoId, viewerId), can_see_reactors: admin });
  } catch (error) {
    console.error("Photo reactions error:", error);
    return fail("Could not load the reactions.", 500);
  }
}

export async function onRequestPost({ request, env }) {
  let userId;
  try { userId = await getUserId(request); } catch (error) { return fail("Please sign in first.", 401); }

  try {
    await ensureTable(env);
    const body = await request.json().catch(() => ({}));
    const photoId = cleanId(body.photo_id);
    const emoji = validEmoji(body.emoji);
    if (!emoji) return fail("Pick a single emoji.");

    const photo = photoId ? await env.DB.prepare("SELECT id FROM gallery_photos WHERE id = ?").bind(photoId).first() : null;
    if (!photo) return fail("That photo could not be found.", 404);

    const had = await env.DB.prepare("SELECT 1 AS yes FROM photo_reactions WHERE photo_id = ? AND user_id = ? AND emoji = ?").bind(photoId, userId, emoji).first();
    if (had) {
      await env.DB.prepare("DELETE FROM photo_reactions WHERE photo_id = ? AND user_id = ? AND emoji = ?").bind(photoId, userId, emoji).run();
    } else {
      const mine = await env.DB.prepare("SELECT COUNT(*) AS total FROM photo_reactions WHERE photo_id = ? AND user_id = ?").bind(photoId, userId).first();
      if (Number(mine?.total || 0) >= MAX_REACTIONS_PER_PHOTO) return fail(`You can add up to ${MAX_REACTIONS_PER_PHOTO} reactions to one photo.`);
      await env.DB.prepare("INSERT OR IGNORE INTO photo_reactions (photo_id, user_id, emoji) VALUES (?, ?, ?)").bind(photoId, userId, emoji).run();
    }

    return answer({ success: true, reactions: await listReactions(env, photoId, userId) });
  } catch (error) {
    console.error("Photo reaction error:", error);
    return fail("Could not save your reaction. Please try again.", 500);
  }
}
