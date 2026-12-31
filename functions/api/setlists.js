// Dream Setlist: the setlists members make (dream-setlist.html makes them, setlists.html shows them).
//
// GET                         -> shared setlists; ?sort=loved, ?page=2. The first page also has the songs members pick most
// GET ?id=ID                  -> one setlist
// GET ?mine=1                 -> your own, shared or not
// GET ?username=NAME          -> the ones a member shares, for their profile
// POST { id?, name, place, mode, main, encore, shared } -> save a new one, or change yours
// DELETE ?id=ID               -> delete yours (admins: any)
//
// The tables are made the first time this runs, so there is no SQL to run.
import { isAdmin } from "../lib/admins.js";
import { answer, cleanId, closed, ensureTables, fail, viewer } from "../lib/setlists.js";
import { current, problem } from "../../setlist-songs.js";

const PAGE = 18;
const MAX_PER_MEMBER = 30;
const text = (value, max) => [...String(value ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim()].slice(0, max).join("");

// names are only shown for members with a public profile, like in the comments
const COLUMNS = `
  s.*, CASE WHEN up.is_public = 1 THEN up.username END AS username, CASE WHEN up.is_public = 1 THEN up.display_name END AS display_name,
  CASE WHEN up.is_public = 1 THEN up.avatar_url END AS avatar_url,
  (SELECT COUNT(*) FROM setlist_reactions r WHERE r.setlist_id = s.id) AS reactions,
  (SELECT COUNT(*) FROM setlist_comments c WHERE c.setlist_id = s.id) AS comments
  FROM dream_setlists s LEFT JOIN user_profiles up ON up.user_id = s.user_id`;

const shape = (row, userId) => ({
  id: row.id, name: row.name, place: row.place, mode: row.mode, main: JSON.parse(row.main_songs).map(current), encore: JSON.parse(row.encore_songs).map(current),
  shared: Boolean(row.is_shared), shared_at: row.shared_at, updated_at: row.updated_at, reactions: row.reactions, comments: row.comments,
  username: row.username || "", display_name: row.display_name || row.username || "Member", avatar_url: row.avatar_url || "",
  mine: Boolean(userId) && row.user_id === userId, can_delete: Boolean(userId) && (row.user_id === userId || isAdmin(userId))
});

export async function onRequestGet({ request, env }) {
  try {
    const userId = await viewer(request);
    const stop = closed(userId);
    if (stop) return stop;
    await ensureTables(env);

    const query = new URL(request.url).searchParams;
    const list = async (rest, ...values) => ((await env.DB.prepare(`SELECT ${COLUMNS} ${rest}`).bind(...values).all()).results || []).map(row => shape(row, userId));

    if (query.has("id")) {
      const [setlist] = await list("WHERE s.id = ? AND (s.is_shared = 1 OR s.user_id = ?)", cleanId(query.get("id")), userId || "");
      return setlist ? answer({ setlist }) : fail("That setlist could not be found.", 404);
    }
    if (query.has("mine")) return answer({ setlists: userId ? await list("WHERE s.user_id = ? ORDER BY s.updated_at DESC, s.id DESC", userId) : [], signed_in: Boolean(userId) });
    if (query.has("username")) {
      return answer({ setlists: await list("WHERE s.is_shared = 1 AND LOWER(up.username) = LOWER(?) AND (up.is_public = 1 OR s.user_id = ?) ORDER BY s.shared_at DESC, s.id DESC LIMIT 12", text(query.get("username"), 60), userId || "") });
    }

    const page = Math.max(1, cleanId(query.get("page")));
    const order = query.get("sort") === "loved" ? "reactions DESC, s.shared_at DESC, s.id DESC" : "s.shared_at DESC, s.id DESC";
    const setlists = await list(`WHERE s.is_shared = 1 ORDER BY ${order} LIMIT ? OFFSET ?`, PAGE + 1, (page - 1) * PAGE);
    const data = { setlists: setlists.slice(0, PAGE), more: setlists.length > PAGE };

    if (page === 1) {
      // a member counts once for each song, however many setlists they share
      const top = await env.DB.prepare(`
        SELECT song, COUNT(DISTINCT user_id) AS members FROM (
          SELECT s.user_id, j.value AS song FROM dream_setlists s, json_each(s.main_songs) j WHERE s.is_shared = 1
          UNION ALL SELECT s.user_id, j.value AS song FROM dream_setlists s, json_each(s.encore_songs) j WHERE s.is_shared = 1
        ) GROUP BY song ORDER BY members DESC, song LIMIT 10`).all();
      const seen = new Set();
      data.top = (top.results || []).map(row => ({ ...row, song: current(row.song) })).filter(row => !seen.has(row.song) && seen.add(row.song));
    }
    return answer(data);
  } catch (error) {
    console.error("Setlists load error:", error);
    return fail("Could not load the setlists.", 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const userId = await viewer(request);
    const stop = closed(userId);
    if (stop) return stop;
    if (!userId) return fail("Please sign in first.", 401);

    const body = await request.json().catch(() => null) || {};
    const wrong = problem(body);
    if (wrong) return fail(wrong);
    await ensureTables(env);

    const shared = body.shared === true ? 1 : 0;
    if (shared && !await env.DB.prepare("SELECT user_id FROM user_profiles WHERE user_id = ?").bind(userId).first()) {
      return fail("Please set up your Muse Archive profile before sharing.", 403);
    }
    const values = [text(body.name, 40) || "Muse", text(body.place, 60), body.mode, JSON.stringify(body.main), JSON.stringify(body.encore), shared];

    if (body.id) {
      // sharing it again later does not move it back to the top
      const changed = await env.DB.prepare(`
        UPDATE dream_setlists SET name = ?, place = ?, mode = ?, main_songs = ?, encore_songs = ?, is_shared = ?,
          shared_at = CASE WHEN ? = 1 THEN COALESCE(shared_at, CURRENT_TIMESTAMP) ELSE shared_at END, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ?`).bind(...values, shared, cleanId(body.id), userId).run();
      return changed.meta.changes ? answer({ id: cleanId(body.id) }) : fail("That setlist could not be found.", 404);
    }

    const have = await env.DB.prepare("SELECT COUNT(*) AS total FROM dream_setlists WHERE user_id = ?").bind(userId).first();
    if (Number(have?.total || 0) >= MAX_PER_MEMBER) return fail(`You can save up to ${MAX_PER_MEMBER} setlists. Delete one to make room.`);
    const made = await env.DB.prepare(`
      INSERT INTO dream_setlists (user_id, name, place, mode, main_songs, encore_songs, is_shared, shared_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP END)`).bind(userId, ...values, shared).run();
    return answer({ id: made.meta.last_row_id }, 201);
  } catch (error) {
    console.error("Setlist save error:", error);
    return fail("Could not save your setlist. Please try again.", 500);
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
    const row = await env.DB.prepare("SELECT user_id FROM dream_setlists WHERE id = ?").bind(id).first();
    if (!row || (row.user_id !== userId && !isAdmin(userId))) return fail("That setlist could not be found.", 404);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM setlist_reactions WHERE setlist_id = ?").bind(id),
      env.DB.prepare("DELETE FROM setlist_comments WHERE setlist_id = ?").bind(id),
      env.DB.prepare("DELETE FROM dream_setlists WHERE id = ?").bind(id)
    ]);
    return answer({ success: true });
  } catch (error) {
    console.error("Setlist delete error:", error);
    return fail("Could not delete the setlist.", 500);
  }
}
