// Shared by the Dream Setlist api files.
import { getUserId } from "./clerk.js";
import { isOwner } from "./admins.js";

// true: only the site owner can use the game (not the other admins). Set it to false to open it to everyone.
export const OWNER_ONLY = false;

export const fail = (message, status = 400) => Response.json({ error: message }, { status });
export const answer = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const cleanId = value => { const id = Number(value); return Number.isSafeInteger(id) && id > 0 ? id : 0; };
export const closed = userId => OWNER_ONLY && !isOwner(userId) ? Response.json({ error: "Dream Setlist is under construction.", closed: true }, { status: 403 }) : null;

// the signed-in member, or null for a guest
export async function viewer(request) {
  if (!request.headers.get("Authorization")) return null;
  try { return await getUserId(request); } catch { return null; }
}

let ready = false;
export async function ensureTables(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS dream_setlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, name TEXT NOT NULL, place TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL,
      main_songs TEXT NOT NULL, encore_songs TEXT NOT NULL, is_shared INTEGER NOT NULL DEFAULT 0, shared_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_dream_setlists_user ON dream_setlists (user_id)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS setlist_reactions (
      setlist_id INTEGER NOT NULL, user_id TEXT NOT NULL, emoji TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (setlist_id, user_id, emoji))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS setlist_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT, setlist_id INTEGER NOT NULL, user_id TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_setlist_comments_setlist ON setlist_comments (setlist_id)")
  ]);
  ready = true;
}

// a setlist this person may see: a shared one, or their own
export const visible = (env, id, userId) => env.DB.prepare("SELECT id, user_id, is_shared FROM dream_setlists WHERE id = ? AND (is_shared = 1 OR user_id = ?)").bind(id, userId || "").first();
