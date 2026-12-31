// Shared by the Muse Sorter api files.
import { isOwner } from "./admins.js";

// true: only the site owner can use the game (not the other admins). Set it to false to open it to everyone.
export const OWNER_ONLY = false;

let ready = false;
export const RANKINGS = {
  word: "ranking", key: "ranking_id", items: "song_rankings", reactions: "ranking_reactions", comments: "ranking_comments",
  closed: userId => OWNER_ONLY && !isOwner(userId) ? Response.json({ error: "Muse Sorter is under construction.", closed: true }, { status: 403 }) : null,
  async ensure(env) {
    if (ready) return;
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS song_rankings (
        id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, songs TEXT NOT NULL, is_shared INTEGER NOT NULL DEFAULT 0, shared_at TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_song_rankings_user ON song_rankings (user_id)"),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS ranking_reactions (
        ranking_id INTEGER NOT NULL, user_id TEXT NOT NULL, emoji TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (ranking_id, user_id, emoji))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS ranking_comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ranking_id INTEGER NOT NULL, user_id TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_ranking_comments_ranking ON ranking_comments (ranking_id)")
    ]);
    ready = true;
  }
};
