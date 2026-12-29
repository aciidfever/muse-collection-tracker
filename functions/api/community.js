// COMMUNITY: posts, topic threads, replies and emoji reactions.
//
// GET  ?threads=1                      -> every thread, most recent activity first
// GET  ?view=feed|following [&before=] -> the main feed, or posts from people you follow
// GET  ?thread=ID [&before=]           -> posts in one thread
// GET  ?post=ID                        -> one post with its replies
// POST { action: "post", body, thread_id?, parent_id? }   write a post, or a reply when parent_id is set
// POST { action: "thread", title, description? }          make a new thread
// POST { action: "react", post_id, emoji }                turn a reaction on or off
// DELETE ?id=POST_ID                   delete your own post (admins can delete any)
// DELETE ?thread=THREAD_ID             admins only; deletes the thread and its posts
//
// The tables are made the first time this runs, so there is no SQL to run.
import { getUserId } from "../lib/clerk.js";
import { isAdmin } from "../lib/admins.js";
import { notifyUser } from "../lib/push.js";

const PAGE_SIZE = 20;
const MAX_POST = 1000;
const MAX_REACTIONS_PER_POST = 8;
const DEFAULT_THREADS = [
  ["Introductions", "Say hello and tell us how you found Muse."],
  ["Collecting", "Vinyl, CDs, rare finds and what's next on your list."],
  ["Live shows", "Tours, setlists, gigs you've been to and gigs you wish you had."],
  ["Merch talk", "Shirts, posters and everything in the merch pages."]
];

let tablesReady = false;

async function ensureTables(env) {
  if (tablesReady) return;

  const existed = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'community_threads'").first();

  await env.DB.batch([
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS community_threads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        user_id TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )
    `),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS community_posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        thread_id INTEGER,
        parent_id INTEGER,
        user_id TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )
    `),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_community_posts_thread ON community_posts (thread_id, parent_id, id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_community_posts_parent ON community_posts (parent_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_community_posts_user ON community_posts (user_id, id)"),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS community_reactions (
        post_id INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        emoji TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (post_id, user_id, emoji)
      )
    `)
  ]);

  // a few starter threads, only the very first time
  if (!existed) {
    await env.DB.batch(DEFAULT_THREADS.map(([title, description]) =>
      env.DB.prepare("INSERT INTO community_threads (title, description) VALUES (?, ?)").bind(title, description)
    ));
  }

  tablesReady = true;
}

const fail = (message, status = 400) => Response.json({ error: message }, { status });

// the signed-in member, or null for a guest who is only reading
async function optionalUser(request) {
  if (!request.headers.get("Authorization")) return null;
  try { return await getUserId(request); } catch (error) { return null; }
}

function cleanBody(value) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

// one emoji only (flags, skin tones and joined emoji count as one)
function validEmoji(value) {
  const emoji = String(value ?? "").trim();
  if (!emoji || emoji.length > 32) return "";
  if (!/^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3)/u.test(emoji)) return "";
  if (/[\p{L}\p{N}]/u.test(emoji.replace(/[0-9#*]\uFE0F?\u20E3/gu, ""))) return "";
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    const parts = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(emoji)];
    if (parts.length !== 1) return "";
  }
  return emoji;
}

const marks = list => list.map(() => "?").join(",");

// turns post rows into what the pages need: author, reactions, reply count, who can delete
async function describePosts(env, rows, viewerId) {
  if (!rows.length) return [];

  const ids = rows.map(row => row.id);
  const authors = [...new Set(rows.map(row => row.user_id))];
  const threadIds = [...new Set(rows.map(row => row.thread_id).filter(Boolean))];
  const admin = isAdmin(viewerId);

  const [profiles, reactions, replies, threads] = await Promise.all([
    env.DB.prepare(`SELECT user_id, username, display_name, avatar_url FROM user_profiles WHERE user_id IN (${marks(authors)})`).bind(...authors).all(),
    env.DB.prepare(`
      SELECT post_id, emoji, COUNT(*) AS total, MAX(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS mine, MIN(created_at) AS first_at
      FROM community_reactions
      WHERE post_id IN (${marks(ids)})
      GROUP BY post_id, emoji
      ORDER BY MIN(rowid) ASC
    `).bind(viewerId || "", ...ids).all(),
    env.DB.prepare(`SELECT parent_id, COUNT(*) AS total FROM community_posts WHERE parent_id IN (${marks(ids)}) GROUP BY parent_id`).bind(...ids).all(),
    threadIds.length
      ? env.DB.prepare(`SELECT id, title FROM community_threads WHERE id IN (${marks(threadIds)})`).bind(...threadIds).all()
      : Promise.resolve({ results: [] })
  ]);

  const byUser = new Map((profiles.results || []).map(p => [p.user_id, p]));
  const replyCount = new Map((replies.results || []).map(r => [r.parent_id, r.total]));
  const threadTitle = new Map((threads.results || []).map(t => [t.id, t.title]));
  const reactionsByPost = new Map();

  for (const item of reactions.results || []) {
    if (!reactionsByPost.has(item.post_id)) reactionsByPost.set(item.post_id, []);
    reactionsByPost.get(item.post_id).push({ emoji: item.emoji, count: item.total, mine: Boolean(item.mine) });
  }

  return rows.map(row => {
    const author = byUser.get(row.user_id) || {};
    return {
      id: row.id,
      thread_id: row.thread_id || null,
      thread_title: row.thread_id ? (threadTitle.get(row.thread_id) || null) : null,
      parent_id: row.parent_id || null,
      body: row.body,
      created_at: row.created_at,
      username: author.username || "member",
      display_name: author.display_name || author.username || "Member",
      avatar_url: author.avatar_url || "",
      reply_count: replyCount.get(row.id) || 0,
      reactions: reactionsByPost.get(row.id) || [],
      can_delete: Boolean(viewerId && (viewerId === row.user_id || admin))
    };
  });
}

async function listPosts(env, where, bindings, before, viewerId) {
  const conditions = ["parent_id IS NULL", ...where];
  const params = [...bindings];

  if (before) {
    conditions.push("id < ?");
    params.push(before);
  }

  const rows = (await env.DB.prepare(`
    SELECT id, thread_id, parent_id, user_id, body, created_at
    FROM community_posts
    WHERE ${conditions.join(" AND ")}
    ORDER BY id DESC
    LIMIT ${PAGE_SIZE + 1}
  `).bind(...params).all()).results || [];

  const more = rows.length > PAGE_SIZE;
  const posts = await describePosts(env, rows.slice(0, PAGE_SIZE), viewerId);
  return { posts, next: more ? posts[posts.length - 1].id : null };
}

export async function onRequestGet({ request, env }) {
  try {
    await ensureTables(env);
    const url = new URL(request.url);
    const viewerId = await optionalUser(request);
    const before = Math.floor(Number(url.searchParams.get("before"))) || 0;

    // THREAD LIST
    if (url.searchParams.get("threads")) {
      const threads = (await env.DB.prepare(`
        SELECT
          t.id, t.title, t.description, t.created_at,
          (SELECT COUNT(*) FROM community_posts p WHERE p.thread_id = t.id AND p.parent_id IS NULL) AS post_count,
          COALESCE((SELECT MAX(p.id) FROM community_posts p WHERE p.thread_id = t.id), 0) AS last_post
        FROM community_threads t
        ORDER BY last_post DESC, t.id DESC
        LIMIT 200
      `).all()).results || [];
      return Response.json({ threads, admin: isAdmin(viewerId) }, { headers: { "Cache-Control": "no-store" } });
    }

    // ONE POST AND ITS REPLIES
    if (url.searchParams.get("post")) {
      const id = Math.floor(Number(url.searchParams.get("post")));
      const row = id > 0 ? await env.DB.prepare("SELECT id, thread_id, parent_id, user_id, body, created_at FROM community_posts WHERE id = ?").bind(id).first() : null;
      if (!row) return fail("That post could not be found.", 404);

      // a link to a reply opens the post it belongs to
      const topId = row.parent_id || row.id;
      const top = row.parent_id
        ? await env.DB.prepare("SELECT id, thread_id, parent_id, user_id, body, created_at FROM community_posts WHERE id = ?").bind(topId).first()
        : row;
      if (!top) return fail("That post could not be found.", 404);

      const replies = (await env.DB.prepare(`
        SELECT id, thread_id, parent_id, user_id, body, created_at
        FROM community_posts WHERE parent_id = ? ORDER BY id ASC LIMIT 300
      `).bind(topId).all()).results || [];

      const [described] = await describePosts(env, [top], viewerId);
      return Response.json({
        post: described,
        replies: await describePosts(env, replies, viewerId)
      }, { headers: { "Cache-Control": "no-store" } });
    }

    // THREAD POSTS
    if (url.searchParams.get("thread")) {
      const id = Math.floor(Number(url.searchParams.get("thread")));
      const thread = id > 0 ? await env.DB.prepare("SELECT id, title, description FROM community_threads WHERE id = ?").bind(id).first() : null;
      if (!thread) return fail("That thread could not be found.", 404);

      const result = await listPosts(env, ["thread_id = ?"], [id], before, viewerId);
      return Response.json({ thread, ...result }, { headers: { "Cache-Control": "no-store" } });
    }

    // FOLLOWING FEED
    if (url.searchParams.get("view") === "following") {
      if (!viewerId) return fail("Please sign in first.", 401);

      const result = await listPosts(
        env,
        ["(user_id IN (SELECT following_id FROM user_follows WHERE follower_id = ?) OR user_id = ?)"],
        [viewerId, viewerId],
        before,
        viewerId
      );
      return Response.json(result, { headers: { "Cache-Control": "no-store" } });
    }

    // MAIN FEED
    const result = await listPosts(env, ["thread_id IS NULL"], [], before, viewerId);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Community load error:", error);
    return fail("Could not load the community right now.", 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    await ensureTables(env);

    let userId;
    try { userId = await getUserId(request); } catch (error) { return fail("Please sign in first.", 401); }

    const body = await request.json().catch(() => ({}));
    const action = body.action;

    const profile = await env.DB.prepare("SELECT username FROM user_profiles WHERE user_id = ?").bind(userId).first();
    if (!profile?.username) return fail("Please finish setting up your profile first.", 400);

    // REACT
    if (action === "react") {
      const postId = Math.floor(Number(body.post_id));
      const emoji = validEmoji(body.emoji);
      if (!(postId > 0) || !emoji) return fail("Pick a single emoji.");

      const post = await env.DB.prepare("SELECT id FROM community_posts WHERE id = ?").bind(postId).first();
      if (!post) return fail("That post could not be found.", 404);

      const had = await env.DB.prepare("SELECT 1 AS yes FROM community_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?").bind(postId, userId, emoji).first();

      if (had) {
        await env.DB.prepare("DELETE FROM community_reactions WHERE post_id = ? AND user_id = ? AND emoji = ?").bind(postId, userId, emoji).run();
      } else {
        const mine = await env.DB.prepare("SELECT COUNT(*) AS total FROM community_reactions WHERE post_id = ? AND user_id = ?").bind(postId, userId).first();
        if (Number(mine?.total || 0) >= MAX_REACTIONS_PER_POST) return fail(`You can add up to ${MAX_REACTIONS_PER_POST} reactions to one post.`);
        await env.DB.prepare("INSERT OR IGNORE INTO community_reactions (post_id, user_id, emoji) VALUES (?, ?, ?)").bind(postId, userId, emoji).run();
      }

      const [described] = await describePosts(env, [(await env.DB.prepare("SELECT id, thread_id, parent_id, user_id, body, created_at FROM community_posts WHERE id = ?").bind(postId).first())], userId);
      return Response.json({ success: true, reactions: described.reactions });
    }

    // NEW THREAD
    if (action === "thread") {
      const title = String(body.title ?? "").replace(/\s+/g, " ").trim();
      const description = String(body.description ?? "").replace(/\s+/g, " ").trim();
      if (title.length < 3 || title.length > 60) return fail("A thread name needs 3 to 60 characters.");
      if (description.length > 200) return fail("The description can be up to 200 characters.");

      const same = await env.DB.prepare("SELECT id FROM community_threads WHERE LOWER(title) = LOWER(?)").bind(title).first();
      if (same) return Response.json({ error: "A thread with that name already exists.", id: same.id }, { status: 409 });

      if (!isAdmin(userId)) {
        const recent = await env.DB.prepare("SELECT COUNT(*) AS total FROM community_threads WHERE user_id = ? AND created_at > datetime('now', '-1 day')").bind(userId).first();
        if (Number(recent?.total || 0) >= 3) return fail("You can make up to 3 threads a day. Try again tomorrow.", 429);
      }

      const result = await env.DB.prepare("INSERT INTO community_threads (title, description, user_id) VALUES (?, ?, ?)").bind(title, description || null, userId).run();
      return Response.json({ success: true, id: result.meta?.last_row_id });
    }

    // NEW POST OR REPLY
    if (action === "post") {
      const text = cleanBody(body.body);
      if (!text) return fail("Write something first.");
      if (text.length > MAX_POST) return fail(`Posts can be up to ${MAX_POST} characters.`);

      let threadId = null;
      let parentId = null;
      let parent = null;

      if (body.parent_id) {
        parent = await env.DB.prepare("SELECT id, thread_id, parent_id, user_id FROM community_posts WHERE id = ?").bind(Math.floor(Number(body.parent_id))).first();
        if (!parent) return fail("That post could not be found.", 404);
        // replies stay one level deep, so a reply to a reply goes onto the main post
        parentId = parent.parent_id || parent.id;
        threadId = parent.thread_id || null;
      } else if (body.thread_id) {
        const thread = await env.DB.prepare("SELECT id FROM community_threads WHERE id = ?").bind(Math.floor(Number(body.thread_id))).first();
        if (!thread) return fail("That thread could not be found.", 404);
        threadId = thread.id;
      }

      const last = await env.DB.prepare("SELECT created_at FROM community_posts WHERE user_id = ? ORDER BY id DESC LIMIT 1").bind(userId).first();
      if (last && Date.now() - Date.parse(last.created_at.replace(" ", "T") + "Z") < 4000) {
        return fail("Slow down a little and try again in a few seconds.", 429);
      }

      const result = await env.DB.prepare("INSERT INTO community_posts (thread_id, parent_id, user_id, body) VALUES (?, ?, ?, ?)").bind(threadId, parentId, userId, text).run();
      const id = result.meta?.last_row_id;

      if (parentId) {
        const top = parent.parent_id ? await env.DB.prepare("SELECT user_id FROM community_posts WHERE id = ?").bind(parentId).first() : parent;
        if (top && top.user_id !== userId) {
          const name = (await env.DB.prepare("SELECT username, display_name FROM user_profiles WHERE user_id = ?").bind(userId).first()) || {};
          await notifyUser(env, top.user_id, {
            title: "New reply",
            body: `${name.display_name || name.username || "Someone"} replied to your post.`,
            url: `/community-post.html?id=${parentId}`
          });
        }
      }

      return Response.json({ success: true, id, post_id: parentId || id });
    }

    return fail("Unknown request.");
  } catch (error) {
    console.error("Community save error:", error);
    return fail("Could not save that right now.", 500);
  }
}

export async function onRequestDelete({ request, env }) {
  try {
    await ensureTables(env);

    let userId;
    try { userId = await getUserId(request); } catch (error) { return fail("Please sign in first.", 401); }

    const url = new URL(request.url);

    // delete a whole thread (admins only)
    if (url.searchParams.get("thread")) {
      if (!isAdmin(userId)) return fail("Only admins can delete threads.", 403);
      const id = Math.floor(Number(url.searchParams.get("thread")));
      if (!(id > 0)) return fail("That thread could not be found.", 404);

      await env.DB.batch([
        env.DB.prepare("DELETE FROM community_reactions WHERE post_id IN (SELECT id FROM community_posts WHERE thread_id = ?)").bind(id),
        env.DB.prepare("DELETE FROM community_posts WHERE thread_id = ?").bind(id),
        env.DB.prepare("DELETE FROM community_threads WHERE id = ?").bind(id)
      ]);
      return Response.json({ success: true });
    }

    // delete one post (and its replies)
    const id = Math.floor(Number(url.searchParams.get("id")));
    const post = id > 0 ? await env.DB.prepare("SELECT id, user_id FROM community_posts WHERE id = ?").bind(id).first() : null;
    if (!post) return fail("That post could not be found.", 404);
    if (post.user_id !== userId && !isAdmin(userId)) return fail("You can only delete your own posts.", 403);

    await env.DB.batch([
      env.DB.prepare("DELETE FROM community_reactions WHERE post_id = ? OR post_id IN (SELECT id FROM community_posts WHERE parent_id = ?)").bind(id, id),
      env.DB.prepare("DELETE FROM community_posts WHERE parent_id = ?").bind(id),
      env.DB.prepare("DELETE FROM community_posts WHERE id = ?").bind(id)
    ]);
    return Response.json({ success: true });
  } catch (error) {
    console.error("Community delete error:", error);
    return fail("Could not delete that right now.", 500);
  }
}
