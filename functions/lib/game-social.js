// Emoji reactions and comments for things members share from the games (setlists and song rankings).
// kind: { word, key, items, reactions, comments, closed(userId), ensure(env) }: the word people see, the name of the id, and the three tables
import { isAdmin } from "./admins.js";
import { validEmoji } from "./emoji.js";
import { getUserId } from "./clerk.js";

export const fail = (message, status = 400) => Response.json({ error: message }, { status });
export const answer = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const cleanId = value => { const id = Number(value); return Number.isSafeInteger(id) && id > 0 ? id : 0; };
export const cleanText = (value, max) => [...String(value ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim()].slice(0, max).join("");

// the signed-in member, or null for a guest
export async function viewer(request) {
  if (!request.headers.get("Authorization")) return null;
  try { return await getUserId(request); } catch { return null; }
}
export const hasProfile = (env, userId) => env.DB.prepare("SELECT user_id FROM user_profiles WHERE user_id = ?").bind(userId).first();

// a shared one, or the viewer's own
const visible = (env, kind, id, userId) => env.DB.prepare(`SELECT id FROM ${kind.items} WHERE id = ? AND (is_shared = 1 OR user_id = ?)`).bind(id, userId || "").first();

// runs the same checks before every request, and turns surprises into a plain message
const guarded = (kind, sorry, needsMember, run) => async ({ request, env }) => {
  try {
    const userId = await viewer(request);
    const stop = kind.closed(userId);
    if (stop) return stop;
    if (needsMember && !userId) return fail("Please sign in first.", 401);
    await kind.ensure(env);
    return await run({ request, env, userId, query: new URL(request.url).searchParams, body: request.method === "POST" ? await request.json().catch(() => null) || {} : {} });
  } catch (error) {
    console.error(`${kind.word} error:`, error);
    return fail(sorry, 500);
  }
};

const MAX_REACTIONS = 8;

// GET ?KEY=ID, GET ?KEY=ID&reactors=1 (admins only), POST { KEY, emoji } turns a reaction on or off
export function reactionsApi(kind) {
  const missing = () => fail(`That ${kind.word} could not be found.`, 404);
  async function list(env, id, userId) {
    const rows = (await env.DB.prepare(`
      SELECT emoji, COUNT(*) AS total, MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS mine
      FROM ${kind.reactions} WHERE ${kind.key} = ? GROUP BY emoji ORDER BY MIN(rowid)`).bind(userId || "", id).all()).results || [];
    return rows.map(row => ({ emoji: row.emoji, count: row.total, mine: Boolean(row.mine) }));
  }
  return {
    get: guarded(kind, "Could not load the reactions.", false, async ({ env, userId, query }) => {
      const id = cleanId(query.get(kind.key));
      if (!await visible(env, kind, id, userId)) return missing();
      if (!query.has("reactors")) return answer({ reactions: await list(env, id, userId), can_see_reactors: isAdmin(userId) });

      if (!isAdmin(userId)) return fail("Only admins can see who reacted.", 403);
      const rows = (await env.DB.prepare(`
        SELECT r.emoji, up.username, up.display_name, up.avatar_url FROM ${kind.reactions} r
        LEFT JOIN user_profiles up ON up.user_id = r.user_id WHERE r.${kind.key} = ? ORDER BY r.rowid LIMIT 500`).bind(id).all()).results || [];
      const groups = [];
      for (const row of rows) {
        let group = groups.find(g => g.emoji === row.emoji);
        if (!group) groups.push(group = { emoji: row.emoji, users: [] });
        group.users.push({ username: row.username || "member", display_name: row.display_name || row.username || "Member", avatar_url: row.avatar_url || "" });
      }
      return answer({ groups });
    }),
    post: guarded(kind, "Could not save your reaction. Please try again.", true, async ({ env, userId, body }) => {
      const id = cleanId(body[kind.key]), emoji = validEmoji(body.emoji);
      if (!emoji) return fail("Pick a single emoji.");
      if (!await visible(env, kind, id, userId)) return missing();
      const removed = await env.DB.prepare(`DELETE FROM ${kind.reactions} WHERE ${kind.key} = ? AND user_id = ? AND emoji = ?`).bind(id, userId, emoji).run();
      if (!removed.meta.changes) {
        const mine = await env.DB.prepare(`SELECT COUNT(*) AS total FROM ${kind.reactions} WHERE ${kind.key} = ? AND user_id = ?`).bind(id, userId).first();
        if (Number(mine?.total || 0) >= MAX_REACTIONS) return fail(`You can add up to ${MAX_REACTIONS} reactions to one ${kind.word}.`);
        await env.DB.prepare(`INSERT OR IGNORE INTO ${kind.reactions} (${kind.key}, user_id, emoji) VALUES (?, ?, ?)`).bind(id, userId, emoji).run();
      }
      return answer({ success: true, reactions: await list(env, id, userId) });
    })
  };
}

// GET ?KEY=ID, POST { KEY, content }, DELETE ?id=COMMENT
export function commentsApi(kind) {
  const missing = () => fail(`That ${kind.word} could not be found.`, 404);
  return {
    get: guarded(kind, "Could not load comments.", false, async ({ env, userId, query }) => {
      const id = cleanId(query.get(kind.key));
      if (!await visible(env, kind, id, userId)) return missing();
      const rows = (await env.DB.prepare(`
        SELECT c.id, c.user_id, c.content, c.created_at, CASE WHEN up.is_public = 1 THEN up.username END AS username,
          CASE WHEN up.is_public = 1 THEN up.display_name END AS display_name, CASE WHEN up.is_public = 1 THEN up.avatar_url END AS avatar_url
        FROM ${kind.comments} c LEFT JOIN user_profiles up ON up.user_id = c.user_id WHERE c.${kind.key} = ? ORDER BY c.id DESC`).bind(id).all()).results || [];
      return answer({ comments: rows.map(({ user_id, ...comment }) => ({ ...comment, can_delete: Boolean(userId) && (user_id === userId || isAdmin(userId)) })) });
    }),
    post: guarded(kind, "Could not post your comment.", true, async ({ env, userId, body }) => {
      const id = cleanId(body[kind.key]), content = typeof body.content === "string" ? body.content.trim() : "";
      if (!content || content.length > 500) return fail("Comments must be between 1 and 500 characters.");
      if (!await visible(env, kind, id, userId)) return missing();
      if (!await hasProfile(env, userId)) return fail("Please set up your Muse Archive profile before commenting.", 403);
      await env.DB.prepare(`INSERT INTO ${kind.comments} (${kind.key}, user_id, content) VALUES (?, ?, ?)`).bind(id, userId, content).run();
      return answer({ success: true }, 201);
    }),
    remove: guarded(kind, "Could not delete comment.", true, async ({ env, userId, query }) => {
      const id = cleanId(query.get("id")), any = isAdmin(userId);
      const removed = await env.DB.prepare(`DELETE FROM ${kind.comments} WHERE id = ?${any ? "" : " AND user_id = ?"}`).bind(...(any ? [id] : [id, userId])).run();
      return removed.meta.changes ? answer({ success: true }) : fail("Comment not found.", 404);
    })
  };
}
