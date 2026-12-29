// Community tables (made the first time they are needed, so there is no SQL to run).
// Deleted posts and archived threads are kept, with who removed them, so admins can look at them and restore them.

const DEFAULT_THREADS = [
  ["Introductions", "Say hello and tell us how you found Muse."],
  ["Collecting", "Vinyl, CDs, rare finds and what's next on your list."],
  ["Live shows", "Tours, setlists, gigs you've been to and gigs you wish you had."],
  ["Merch talk", "Shirts, posters and everything in the merch pages."]
];
const CARD_THREAD = ["Card requests", "Looking for a card, or have one to share? Attach the cards to your post. If you own a card someone wants, you'll see a badge on it."];

let tablesReady = false;

async function addColumn(env, table, column, type) {
  const columns = (await env.DB.prepare(`PRAGMA table_info(${table})`).all()).results || [];
  if (columns.some(c => c.name === column)) return;
  try {
    await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run();
  } catch (error) {
    if (!/duplicate column/i.test(error.message)) throw error;
  }
}

export async function ensureTables(env) {
  if (tablesReady) return;

  const existed = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'community_threads'").first();

  await env.DB.batch([
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS community_threads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        user_id TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        kind TEXT,
        archived_at TEXT,
        archived_by TEXT
      )
    `),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS community_posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        thread_id INTEGER,
        parent_id INTEGER,
        user_id TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        card_refs TEXT,
        deleted_at TEXT,
        deleted_by TEXT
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

  // tables made by the first version get the new columns
  for (const [table, column, type] of [
    ["community_threads", "kind", "TEXT"], ["community_threads", "archived_at", "TEXT"], ["community_threads", "archived_by", "TEXT"],
    ["community_posts", "card_refs", "TEXT"], ["community_posts", "deleted_at", "TEXT"], ["community_posts", "deleted_by", "TEXT"]
  ]) await addColumn(env, table, column, type);

  if (!existed) {
    await env.DB.batch(DEFAULT_THREADS.map(([title, description]) =>
      env.DB.prepare("INSERT INTO community_threads (title, description) VALUES (?, ?)").bind(title, description)
    ));
  }

  // the card request thread is added once (even if an admin later archives it)
  await env.DB.prepare(`
    INSERT INTO community_threads (title, description, kind)
    SELECT ?, ?, 'cards' WHERE NOT EXISTS (SELECT 1 FROM community_threads WHERE kind = 'cards')
  `).bind(CARD_THREAD[0], CARD_THREAD[1]).run();

  tablesReady = true;
}
