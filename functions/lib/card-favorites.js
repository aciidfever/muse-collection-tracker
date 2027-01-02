import { isOwner } from "./admins.js";

// FAVORITES AND BINDER LOOKS for the card game. The tables are made the first time they are needed.
//  card_favorites: cards (one exact version each) a member has put in their Favorites binder, and the pocket each one sits in.
//    A favorite is LOCKED: no copy of that version can be traded, gifted, traded in or used in the Frame Maker until it is unfavorited.
//  card_binders: how each of a member's binders looks: { cover, stickers: [{ pack, card, x, y, s, r }] }
let made = false;
export async function ensureBinderTables(env) {
  if (made) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS card_favorites (
      user_id TEXT NOT NULL, pack_id TEXT NOT NULL, card_id TEXT NOT NULL, slot INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, pack_id, card_id))`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS card_binders (
      user_id TEXT NOT NULL, pack_id TEXT NOT NULL, look TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, pack_id))`)
  ]);
  made = true;
}

// add to a WHERE on user_pack_cards to leave favorites alone
export const NOT_FAVORITE = `NOT EXISTS (SELECT 1 FROM card_favorites f
  WHERE f.user_id = user_pack_cards.user_id AND f.pack_id = user_pack_cards.pack_id AND f.card_id = user_pack_cards.card_id)`;

export const isFavorite = async (env, userId, pack, card) =>
  Boolean(await env.DB.prepare("SELECT 1 AS yes FROM card_favorites WHERE user_id = ? AND pack_id = ? AND card_id = ?").bind(userId, pack, card).first());

// every favorite someone has, as a set of "pack|card"
export async function favoriteKeys(env, userId) {
  const rows = (await env.DB.prepare("SELECT pack_id, card_id FROM card_favorites WHERE user_id = ?").bind(userId).all()).results || [];
  return new Set(rows.map(r => r.pack_id + "|" + r.card_id));
}

// WHO CAN USE THE NEW BINDER. true = everyone (also flip BINDER_PUBLIC in packs/packs-common.js).
// Until then: the site owner and the testers. Testers are kept by account in binder_testers, so nobody gets in by taking a name that became free.
const BINDER_PUBLIC = false;
const FIRST_TESTERS = ["chriswolstenholme"];   // looked up once, when the table is made
let testers = new Set(), testersAt = 0;
export async function canUseBinder(env, userId) {
  if (BINDER_PUBLIC || isOwner(userId)) return true;
  if (!userId) return false;
  if (Date.now() - testersAt > 60000) {
    try {
      const made = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'binder_testers'").first();
      if (!made) {
        try {
          await env.DB.batch([
            env.DB.prepare("CREATE TABLE binder_testers (user_id TEXT PRIMARY KEY, username TEXT, added_at TEXT DEFAULT CURRENT_TIMESTAMP)"),
            env.DB.prepare("INSERT INTO binder_testers (user_id, username) SELECT user_id, username FROM user_profiles WHERE LOWER(username) IN (SELECT value FROM json_each(?))").bind(JSON.stringify(FIRST_TESTERS))
          ]);
        } catch (error) { if (!/already exists/i.test(error.message)) throw error; }   // another visit made it a moment ago
      }
      testers = new Set(((await env.DB.prepare("SELECT user_id FROM binder_testers").all()).results || []).map(r => r.user_id));
      testersAt = Date.now();
    } catch (error) { console.error("Could not read the binder testers:", error); return false; }
  }
  return testers.has(userId);
}
