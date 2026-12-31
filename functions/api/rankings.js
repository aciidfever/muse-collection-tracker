// Muse Sorter: the song rankings members make (muse-sorter.html makes them, rankings.html shows them).
//
// GET                         -> shared rankings; ?sort=loved, ?page=2. The first page also has everyone's combined top 10
// GET ?id=ID                  -> one ranking
// GET ?mine=1                 -> your own, shared or not
// GET ?username=NAME          -> the ones a member shares, for their profile
// POST { id?, songs, shared } -> save a new one, or change yours
// DELETE ?id=ID               -> delete yours (admins: any)
//
// The tables are made the first time this runs, so there is no SQL to run.
import { isAdmin } from "../lib/admins.js";
import { answer, cleanId, cleanText, fail, hasProfile, viewer } from "../lib/game-social.js";
import { RANKINGS } from "../lib/rankings.js";
import { currentId, SONGS } from "../../sorter-songs.js";

const PAGE = 18;
const MAX_PER_MEMBER = 30;

// names are only shown for members with a public profile, like in the comments
const COLUMNS = `
  s.*, CASE WHEN up.is_public = 1 THEN up.username END AS username, CASE WHEN up.is_public = 1 THEN up.display_name END AS display_name,
  CASE WHEN up.is_public = 1 THEN up.avatar_url END AS avatar_url,
  (SELECT COUNT(*) FROM ranking_reactions r WHERE r.ranking_id = s.id) AS reactions,
  (SELECT COUNT(*) FROM ranking_comments c WHERE c.ranking_id = s.id) AS comments
  FROM song_rankings s LEFT JOIN user_profiles up ON up.user_id = s.user_id`;

const shape = (row, userId) => ({
  id: row.id, songs: JSON.parse(row.songs).map(currentId).filter(id => SONGS.has(id)), shared: Boolean(row.is_shared), shared_at: row.shared_at, reactions: row.reactions, comments: row.comments,
  username: row.username || "", display_name: row.display_name || row.username || "Member", avatar_url: row.avatar_url || "",
  mine: Boolean(userId) && row.user_id === userId, can_delete: Boolean(userId) && (row.user_id === userId || isAdmin(userId))
});

export async function onRequestGet({ request, env }) {
  try {
    const userId = await viewer(request);
    const stop = RANKINGS.closed(userId);
    if (stop) return stop;
    await RANKINGS.ensure(env);

    const query = new URL(request.url).searchParams;
    const list = async (rest, ...values) => ((await env.DB.prepare(`SELECT ${COLUMNS} ${rest}`).bind(...values).all()).results || []).map(row => shape(row, userId)).filter(row => row.songs.length);

    if (query.has("id")) {
      const [ranking] = await list("WHERE s.id = ? AND (s.is_shared = 1 OR s.user_id = ?)", cleanId(query.get("id")), userId || "");
      return ranking ? answer({ ranking }) : fail("That ranking could not be found.", 404);
    }
    if (query.has("mine")) return answer({ rankings: userId ? await list("WHERE s.user_id = ? ORDER BY s.updated_at DESC, s.id DESC", userId) : [], signed_in: Boolean(userId) });
    if (query.has("username")) {
      return answer({ rankings: await list("WHERE s.is_shared = 1 AND LOWER(up.username) = LOWER(?) AND (up.is_public = 1 OR s.user_id = ?) ORDER BY s.shared_at DESC, s.id DESC LIMIT 6", cleanText(query.get("username"), 60), userId || "") });
    }

    const page = Math.max(1, cleanId(query.get("page")));
    const order = query.get("sort") === "loved" ? "reactions DESC, s.shared_at DESC, s.id DESC" : "s.shared_at DESC, s.id DESC";
    const rankings = await list(`WHERE s.is_shared = 1 ORDER BY ${order} LIMIT ? OFFSET ?`, PAGE + 1, (page - 1) * PAGE);
    const data = { rankings: rankings.slice(0, PAGE), more: rankings.length > PAGE };

    if (page === 1) {
      // each member's newest shared top 10 counts: 10 points for first place down to 1 for tenth
      const top = await env.DB.prepare(`
        SELECT j.value AS song, SUM(10 - j.key) AS points, COUNT(*) AS members FROM song_rankings s, json_each(s.songs) j
        WHERE s.is_shared = 1 AND j.key < 10 AND s.id = (SELECT MAX(x.id) FROM song_rankings x WHERE x.user_id = s.user_id AND x.is_shared = 1)
        GROUP BY j.value ORDER BY points DESC, members DESC, song LIMIT 10`).all();
      data.top = (top.results || []).map(row => ({ ...row, song: currentId(row.song) })).filter(row => SONGS.has(row.song));
    }
    return answer(data);
  } catch (error) {
    console.error("Rankings load error:", error);
    return fail("Could not load the rankings.", 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const userId = await viewer(request);
    const stop = RANKINGS.closed(userId);
    if (stop) return stop;
    if (!userId) return fail("Please sign in first.", 401);

    const body = await request.json().catch(() => null) || {};
    const songs = body.songs;
    if (!Array.isArray(songs) || !songs.length) return fail("There is nothing in that ranking yet.");
    if (songs.some(id => typeof id !== "string" || !SONGS.has(id)) || new Set(songs).size !== songs.length) return fail("That ranking could not be read.");
    await RANKINGS.ensure(env);

    const shared = body.shared === true ? 1 : 0;
    if (shared && !await hasProfile(env, userId)) return fail("Please set up your Muse Archive profile before sharing.", 403);

    if (body.id) {
      const changed = await env.DB.prepare(`
        UPDATE song_rankings SET songs = ?, is_shared = ?, shared_at = CASE WHEN ? = 1 THEN COALESCE(shared_at, CURRENT_TIMESTAMP) ELSE shared_at END, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ?`).bind(JSON.stringify(songs), shared, shared, cleanId(body.id), userId).run();
      return changed.meta.changes ? answer({ id: cleanId(body.id) }) : fail("That ranking could not be found.", 404);
    }

    const have = await env.DB.prepare("SELECT COUNT(*) AS total FROM song_rankings WHERE user_id = ?").bind(userId).first();
    if (Number(have?.total || 0) >= MAX_PER_MEMBER) return fail(`You can save up to ${MAX_PER_MEMBER} rankings. Delete one to make room.`);
    const made = await env.DB.prepare("INSERT INTO song_rankings (user_id, songs, is_shared, shared_at) VALUES (?, ?, ?, CASE WHEN ? = 1 THEN CURRENT_TIMESTAMP END)").bind(userId, JSON.stringify(songs), shared, shared).run();
    return answer({ id: made.meta.last_row_id }, 201);
  } catch (error) {
    console.error("Ranking save error:", error);
    return fail("Could not save your ranking. Please try again.", 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    const userId = await viewer(request);
    const stop = RANKINGS.closed(userId);
    if (stop) return stop;
    if (!userId) return fail("Please sign in first.", 401);
    await RANKINGS.ensure(env);

    const id = cleanId(new URL(request.url).searchParams.get("id"));
    const row = await env.DB.prepare("SELECT user_id FROM song_rankings WHERE id = ?").bind(id).first();
    if (!row || (row.user_id !== userId && !isAdmin(userId))) return fail("That ranking could not be found.", 404);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM ranking_reactions WHERE ranking_id = ?").bind(id),
      env.DB.prepare("DELETE FROM ranking_comments WHERE ranking_id = ?").bind(id),
      env.DB.prepare("DELETE FROM song_rankings WHERE id = ?").bind(id)
    ]);
    return answer({ success: true });
  } catch (error) {
    console.error("Ranking delete error:", error);
    return fail("Could not delete the ranking.", 500);
  }
}
