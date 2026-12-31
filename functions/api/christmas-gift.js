// Christmas gift: every member gets one free pack of 10 cards (legendary + sticker cards they don't own yet).
// It opens at 12:00 AM on Dec 25, 2026 in each member's own time zone (the page sends it), and can only be claimed once.
// GET  ?tz=America/Chicago -> { available, claimed }
// POST { tz } -> claims the gift and returns the 10 cards
// Admin only: add ?preview=1 (GET) or { "preview": true } (POST) to try the popup without using up the gift.
import { getUserId } from "../lib/clerk.js";

const ADMIN_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
const YEAR = 2026;
const OPEN_DATE = "2026-12-25";
const EARLIEST = Date.UTC(2026, 11, 24, 10, 0, 0);   // Dec 25 12:00 AM in the earliest time zone on Earth (UTC+14)

// is it Dec 25 (or later) where this member is? Bad or missing time zones count as Chicago time.
function isOpen(tz) {
  if (Date.now() < EARLIEST) return false;
  const day = zone => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now()));
  let today;
  try { today = day(String(tz || "America/Chicago")); } catch (e) { today = day("America/Chicago"); }
  return today >= OPEN_DATE;
}
const GIFT_SIZE = 10;

const pick = list => list[Math.floor(Math.random() * list.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const keyOf = (rel, back) => back ? rel + "||" + back : rel;

async function ensureTable(env) {
  await env.DB.prepare(`
    CREATE TABLE IF NOT EXISTS christmas_gifts (
      user_id TEXT NOT NULL,
      year INTEGER NOT NULL,
      cards TEXT,
      claimed_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, year)
    )
  `).run();
}

async function loadPacks(env, url) {
  const u = new URL("/packs/packs.json", url);
  const r = env.ASSETS ? await env.ASSETS.fetch(u) : await fetch(u);
  if (!r.ok) throw new Error("Could not load the packs");
  const m = await r.json();
  return (m.packs || []).filter(p => !p.soon && !p.virtual && p.cards);
}

// every legendary / sticker card the member has none of (in any version)
function unownedPool(packs, counts, rarity) {
  const out = [];
  for (const p of packs) {
    const mine = counts[p.id] || {};
    const list = (p.cards && p.cards[rarity]) || [];
    for (const rel of list) {
      const backs = rarity === "sticker"
        ? [(p.stickerBacks && p.stickerBacks[rel]) || null]
        : (p.backs && p.backs.length ? p.backs : [null]);
      const owned = backs.some(b => (mine[keyOf(rel, b)] || 0) > 0) || Object.keys(mine).some(k => mine[k] > 0 && k.startsWith(rel + "||frame:")) || (mine[rel] || 0) > 0;
      if (owned) continue;
      out.push({ pack: p.id, rel, back: pick(backs), rarity });
    }
  }
  return out;
}

function drawGift(packs, counts) {
  const leg = shuffle(unownedPool(packs, counts, "legendary"));
  const stk = shuffle(unownedPool(packs, counts, "sticker"));
  let nl = Math.min(GIFT_SIZE / 2, leg.length), ns = Math.min(GIFT_SIZE / 2, stk.length);
  // if one kind runs short, fill with the other
  if (nl < GIFT_SIZE / 2) ns = Math.min(GIFT_SIZE - nl, stk.length);
  if (ns < GIFT_SIZE / 2) nl = Math.min(GIFT_SIZE - ns, leg.length);
  return shuffle([...leg.slice(0, nl), ...stk.slice(0, ns)]).map(c => ({ ...c, key: keyOf(c.rel, c.back) }));
}

async function myCounts(env, userId) {
  const rows = (await env.DB.prepare(`SELECT pack_id, card_id, count FROM user_pack_cards WHERE user_id = ? AND count > 0`).bind(userId).all()).results || [];
  const counts = {};
  for (const r of rows) (counts[r.pack_id] = counts[r.pack_id] || {})[r.card_id] = r.count;
  return counts;
}

const fail = error => Response.json(
  { success: false, error: error.message },
  { status: /sign in|Authentication|token/i.test(error.message) ? 401 : 500 }
);

export async function onRequestGet({ request, env }) {
  try {
    const userId = await getUserId(request);
    const preview = userId === ADMIN_ID && new URL(request.url).searchParams.get("preview") === "1";
    if (preview) return Response.json({ success: true, available: true, claimed: false, preview: true });
    if (!isOpen(new URL(request.url).searchParams.get("tz"))) return Response.json({ success: true, available: false, claimed: false });
    await ensureTable(env);
    const row = await env.DB.prepare(`SELECT 1 AS x FROM christmas_gifts WHERE user_id = ? AND year = ?`).bind(userId, YEAR).first();
    return Response.json({ success: true, available: true, claimed: !!row });
  } catch (error) { return fail(error); }
}

export async function onRequestPost({ request, env }) {
  let claimedRow = false, userId = null;
  try {
    userId = await getUserId(request);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const preview = userId === ADMIN_ID && body && body.preview === true;
    if (!preview && !isOpen(body && body.tz)) throw new Error("Your gift isn't ready yet. Come back on Christmas!");

    const packs = await loadPacks(env, request.url);

    if (preview) {
      const cards = drawGift(packs, await myCounts(env, userId));
      return Response.json({ success: true, preview: true, cards });
    }

    await ensureTable(env);
    const ins = await env.DB.prepare(`INSERT OR IGNORE INTO christmas_gifts (user_id, year) VALUES (?, ?)`).bind(userId, YEAR).run();
    if (!ins.meta || !ins.meta.changes) return Response.json({ success: false, claimed: true, error: "You already opened your Christmas gift." }, { status: 409 });
    claimedRow = true;

    const cards = drawGift(packs, await myCounts(env, userId));
    if (cards.length) {
      await env.DB.batch(cards.map(c => env.DB.prepare(`
        INSERT INTO user_pack_cards (user_id, pack_id, card_id, count)
        VALUES (?, ?, ?, 1)
        ON CONFLICT(user_id, pack_id, card_id)
        DO UPDATE SET count = count + 1, updated_at = CURRENT_TIMESTAMP
      `).bind(userId, c.pack, c.key)));
    }
    await env.DB.prepare(`UPDATE christmas_gifts SET cards = ? WHERE user_id = ? AND year = ?`)
      .bind(JSON.stringify(cards.map(c => [c.pack, c.key])), userId, YEAR).run();

    return Response.json({ success: true, cards });
  } catch (error) {
    // if saving the cards failed, give the gift back so they can try again
    if (claimedRow && userId) { try { await env.DB.prepare(`DELETE FROM christmas_gifts WHERE user_id = ? AND year = ?`).bind(userId, YEAR).run(); } catch (e) {} }
    return fail(error);
  }
}
