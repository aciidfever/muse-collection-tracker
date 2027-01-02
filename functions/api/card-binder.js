import { getUserId } from "../lib/clerk.js";
import { ensureBinderTables } from "../lib/card-favorites.js";
import { isOwner } from "../lib/admins.js";

// false = only the site owner can use it (also flip BINDER_PUBLIC in packs/packs-common.js)
const BINDER_PUBLIC = false;

// The signed-in member's Favorites binder and how their binders look.
// GET  -> { favorites: [{ pack, card, slot }], looks: { packId: { cover, stickers } } }
// POST { action: "favorite", pack, card, on }        put a card you own in Favorites, or take it out
// POST { action: "arrange", slots: [{ pack, card, slot }] }   which pocket each favorite sits in
// POST { action: "look", pack, cover, stickers }     the cover and stickers of one binder (pack "~favorites" is the Favorites binder)
const MAX_FAVORITES = 270, MAX_STICKERS = 40, MAX_SLOT = 539;

class HttpError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const text = (value, max) => {
  const s = String(value || "");
  if (!s || s.length > max) throw new HttpError("Missing card.");
  return s;
};
const num = (value, min, max) => {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new HttpError("That didn't look right. Please try again.");
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
};

async function member(request) {
  let id;
  try { id = await getUserId(request); } catch { throw new HttpError("Please sign in first.", 401); }
  if (!BINDER_PUBLIC && !isOwner(id)) throw new HttpError("This isn't available yet.", 403);
  return id;
}

// copies held of one exact version (cards saved before backs were tracked count as the card with no back)
async function held(env, userId, pack, card) {
  const row = await env.DB.prepare("SELECT SUM(count) AS n FROM user_pack_cards WHERE user_id = ? AND pack_id = ? AND card_id IN (?, ?) AND count > 0")
    .bind(userId, pack, card, card.includes("||frame:") ? card : card.split("||")[0]).first();
  return row?.n || 0;
}

async function favorite(env, userId, body) {
  const pack = text(body.pack, 200), card = text(body.card, 300);
  if (card.startsWith("~")) throw new HttpError("Missing card.");
  if (!body.on) {
    await env.DB.prepare("DELETE FROM card_favorites WHERE user_id = ? AND pack_id = ? AND card_id = ?").bind(userId, pack, card).run();
    return { on: false };
  }
  if (!(await held(env, userId, pack, card))) throw new HttpError("You can only favorite cards you own.");
  const used = ((await env.DB.prepare("SELECT slot FROM card_favorites WHERE user_id = ?").bind(userId).all()).results || []).map(r => r.slot);
  if (used.length >= MAX_FAVORITES) throw new HttpError(`Your Favorites binder is full (${MAX_FAVORITES} cards).`);
  let slot = 0;
  while (used.includes(slot)) slot++;
  const statements = [
    env.DB.prepare("INSERT OR IGNORE INTO card_favorites (user_id, pack_id, card_id, slot) VALUES (?, ?, ?, ?)").bind(userId, pack, card, slot)
  ];
  await env.DB.batch(statements);
  // a favorite can't be traded, so it comes off the trade list too
  try {
    await env.DB.prepare("DELETE FROM card_profile_items WHERE user_id = ? AND kind = 'trade' AND pack_id = ? AND card_id IN (?, ?)")
      .bind(userId, pack, card, card.includes("||frame:") ? card : card.split("||")[0]).run();
  } catch (e) { /* no trade lists yet */ }
  const row = await env.DB.prepare("SELECT slot FROM card_favorites WHERE user_id = ? AND pack_id = ? AND card_id = ?").bind(userId, pack, card).first();
  return { on: true, slot: row ? row.slot : slot };
}

async function arrange(env, userId, body) {
  const list = Array.isArray(body.slots) ? body.slots.slice(0, MAX_FAVORITES) : [];
  const taken = new Set(), statements = [];
  for (const it of list) {
    const slot = Number(it && it.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot > MAX_SLOT || taken.has(slot)) throw new HttpError("That didn't look right. Please try again.");
    taken.add(slot);
    statements.push(env.DB.prepare("UPDATE card_favorites SET slot = ? WHERE user_id = ? AND pack_id = ? AND card_id = ?").bind(slot, userId, text(it.pack, 200), text(it.card, 300)));
  }
  if (statements.length) await env.DB.batch(statements);
  return {};
}

async function look(env, userId, body) {
  const pack = text(body.pack, 200), cover = String(body.cover || "red");
  if (!/^(red|black|white|gold|holo|(color|art)(:[^"<>\\]{1,120})?)$/.test(cover)) throw new HttpError("That cover doesn't exist.");
  const stickers = (Array.isArray(body.stickers) ? body.stickers : []).slice(0, MAX_STICKERS).map(s => ({
    pack: text(s && s.pack, 200), card: text(s && s.card, 300),
    x: num(s.x, 0, 100), y: num(s.y, 0, 100), s: num(s.s, 8, 90), r: num(s.r, -360, 360)
  }));
  // only stickers you have earned, and only as many of each as you own
  const use = new Map();
  for (const s of stickers) {
    if (!/^stickers\//i.test(s.card)) throw new HttpError("Only stickers can go on the cover.");
    if (pack !== "~favorites" && s.pack !== pack) throw new HttpError("Only this album's stickers can go on this binder.");
    const k = JSON.stringify([s.pack, s.card]);
    use.set(k, (use.get(k) || 0) + 1);
  }
  for (const [k, n] of use) {
    const [p, c] = JSON.parse(k);
    const row = await env.DB.prepare("SELECT SUM(count) AS n FROM user_pack_cards WHERE user_id = ? AND pack_id = ? AND (card_id = ? OR substr(card_id, 1, length(?) + 2) = ? || '||')").bind(userId, p, c, c, c).first();
    if ((row?.n || 0) < n) throw new HttpError("You can only use stickers you own.");
  }
  await env.DB.prepare(`INSERT INTO card_binders (user_id, pack_id, look) VALUES (?, ?, ?)
    ON CONFLICT(user_id, pack_id) DO UPDATE SET look = excluded.look, updated_at = CURRENT_TIMESTAMP`).bind(userId, pack, JSON.stringify({ cover, stickers })).run();
  return {};
}

const fail = error => {
  if (!(error instanceof HttpError)) console.error("Binder:", error);
  return Response.json({ success: false, error: error instanceof HttpError ? error.message : "That couldn't be saved. Please try again." }, { status: error.status || 500 });
};

export async function onRequestGet({ request, env }) {
  try {
    const userId = await member(request);
    await ensureBinderTables(env);
    const favorites = (await env.DB.prepare("SELECT pack_id AS pack, card_id AS card, slot FROM card_favorites WHERE user_id = ? ORDER BY slot").bind(userId).all()).results || [];
    const looks = {};
    for (const r of (await env.DB.prepare("SELECT pack_id, look FROM card_binders WHERE user_id = ?").bind(userId).all()).results || []) {
      try { looks[r.pack_id] = JSON.parse(r.look); } catch (e) { /* start that one fresh */ }
    }
    return Response.json({ success: true, favorites, looks });
  } catch (error) { return fail(error); }
}

export async function onRequestPost({ request, env }) {
  try {
    const userId = await member(request);
    const body = await request.json().catch(() => ({}));
    await ensureBinderTables(env);
    const act = { favorite, arrange, look }[body.action];
    if (!act) throw new HttpError("Unknown action.");
    return Response.json({ success: true, ...(await act(env, userId, body)) });
  } catch (error) { return fail(error); }
}
