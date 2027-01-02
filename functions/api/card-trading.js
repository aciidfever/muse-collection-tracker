import { notifyUser } from "../lib/push.js";
import { ensureBinderTables, favoriteKeys, isFavorite, NOT_FAVORITE } from "../lib/card-favorites.js";

// Gifting, trading and trade-ins for the Muse card packs.
// Works on the same user_pack_cards table as card-packs.js.
//
// Rules
//  - Only DUPLICATES can leave your collection (you always keep at least one copy).
//  - Favorites are locked: no copy of a favorited version can leave your collection or be asked for (see card-favorites.js).
//  - Gifts: up to 5 per rolling 24 hours.
//  - Trades: 1 card for 1 card, both sides must have a duplicate to give.
//  - Trade-in: 20 Common / 20 Rare / 5 Legendary duplicates -> 1 card you don't have (same pack).
//    Once you own EVERY version of every Common in a pack, 30 Common duplicates -> 1 Rare you don't have.
//    Once you own EVERY version of every Rare in a pack, 50 Rare duplicates -> 1 Legendary you don't have.
//  - Frame Maker: once you own every version of a card, 25 (Common) / 15 (Rare) / 10 (Legendary) extra copies of that
//    same card (all its versions together) -> 1 copy of it in the album's own frame,
//    with a random card back they don't have it framed with yet. One of every version is always kept.

const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

const GIFT_LIMIT = 5;                                   // per rolling 24 hours
const TRADE_IN_COST = { common: 20, rare: 20, legendary: 5 };
const UPGRADE = { common: { to: "rare", cost: 30 }, rare: { to: "legendary", cost: 50 } };
const FRAME_MAKER_PUBLIC = true;                       // false = only the site owner can use the Frame Maker (also change it in /packs/trading.js)
const OWNER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
const FRAME_COST = { common: 25, rare: 15, legendary: 10 };
// the frames that belong to an album (a copy of FRAMES in /packs/packs-common.js; the Christmas frame can't be made)
const ALBUM_FRAMES = {
  "The Wow! Signal": ["frame:wow"],
  "Showbiz": ["frame:showbiz"],
  "Muse with Animals": ["frame:dog", "frame:cat"],
  "Hullabaloo": ["frame:hullabaloo"],
  "Origin of Symmetry": ["frame:plug", "frame:forks"],
  "Black Holes and Revelations": ["frame:horse", "frame:person", "frame:hands"],
  "Drones": ["frame:drones"]
};
const MAX_PENDING_SENT = 10;                            // open trade offers per person
const TRADE_EXPIRES = "-7 days";                        // unanswered offers disappear after a week

class HttpError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

/* ---------- sign-in (same check as card-packs.js) ---------- */
function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function verifyClerkToken(token, expectedOrigin) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid token");

  const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));

  if (header.alg !== "RS256" || !header.kid) throw new Error("Invalid token algorithm");

  const response = await fetch(JWKS_URL);
  if (!response.ok) throw new Error("Could not load signing keys");

  const jwks = await response.json();
  const jwk = jwks.keys.find(key => key.kid === header.kid);
  if (!jwk) throw new Error("Signing key not found");

  const publicKey = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
  );

  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", publicKey, decodeBase64Url(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  );

  const now = Math.floor(Date.now() / 1000);
  if (
    !valid || claims.iss !== CLERK_ISSUER || !claims.sub || !claims.exp ||
    claims.exp <= now || (claims.nbf && claims.nbf > now) ||
    (claims.azp && claims.azp !== expectedOrigin)
  ) throw new Error("Authentication failed");

  return claims.sub;
}

async function getUserId(request) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Please sign in first.");
  return verifyClerkToken(token, new URL(request.url).origin);
}

/* ---------- the pack list (packs.json is the source of truth for what exists) ---------- */
let manifestCache = null, manifestAt = 0;
async function loadManifest(request) {
  if (manifestCache && Date.now() - manifestAt < 60000) return manifestCache;
  const res = await fetch(new URL("/packs/packs.json", request.url).toString());
  if (!res.ok) throw new HttpError("Couldn't load the pack list. Try again.", 500);
  manifestCache = await res.json();
  manifestAt = Date.now();
  return manifestCache;
}

const rarityOf = cardId => {
  const r = String(cardId).split("||")[0].split("/")[0].toLowerCase();
  return r === "stickers" ? "sticker" : r;
};
const keyOf = (rel, back) => back ? rel + "||" + back : rel;
// a framed copy is its own extra version. It never counts as a spare for trade-ins, and even a single copy can be traded.
const isFramed = cardId => String(cardId).includes("||frame:");
const keepOf = cardId => isFramed(cardId) ? 0 : 1;
// every owned "version" of a card: one per pack back (stickers have only their own back)
function versionsOf(pack, rel) {
  if (rarityOf(rel) === "sticker" || rarityOf(rel) === "lyrics") return [(pack.stickerBacks && pack.stickerBacks[rel]) || null];
  return pack.backs && pack.backs.length ? pack.backs : [null];
}

/* ---------- small database helpers ---------- */
const upsertCard = (env, userId, pack, card, n) =>
  env.DB.prepare(`
    INSERT INTO user_pack_cards (user_id, pack_id, card_id, count)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, pack_id, card_id)
    DO UPDATE SET count = count + excluded.count, updated_at = CURRENT_TIMESTAMP
  `).bind(userId, pack, card, n);

async function giveCard(env, userId, pack, card, n = 1) {
  await upsertCard(env, userId, pack, card, n).run();
}

// Removes n copies, but only if that still leaves at least one. Returns true when it worked.
async function takeDuplicate(env, userId, pack, card, n = 1) {
  const res = await env.DB.prepare(`
    UPDATE user_pack_cards
    SET count = count - ?, updated_at = CURRENT_TIMESTAMP
    WHERE user_id = ? AND pack_id = ? AND card_id = ? AND count >= ? + ? AND ${NOT_FAVORITE}
  `).bind(n, userId, pack, card, n, keepOf(card)).run();
  return (res.meta?.changes || 0) > 0;
}

async function getCount(env, userId, pack, card) {
  const row = await env.DB.prepare(`
    SELECT count FROM user_pack_cards WHERE user_id = ? AND pack_id = ? AND card_id = ?
  `).bind(userId, pack, card).first();
  return row ? row.count : 0;
}

// Cards collected before backs were tracked are stored without a back. Move them onto
// the pack's first back so every copy belongs to exactly one version.
async function normalize(env, userId, manifest) {
  const rows = (await env.DB.prepare(`
    SELECT pack_id, card_id, count FROM user_pack_cards
    WHERE user_id = ? AND count > 0 AND card_id NOT LIKE '%||%'
  `).bind(userId).all()).results || [];

  const statements = [];
  for (const row of rows) {
    if (rarityOf(row.card_id) === "sticker" || rarityOf(row.card_id) === "lyrics") continue;
    const pack = manifest.packs.find(p => p.id === row.pack_id);
    if (!pack || !pack.backs || !pack.backs.length) continue;
    statements.push(upsertCard(env, userId, row.pack_id, keyOf(row.card_id, pack.backs[0]), row.count));
    statements.push(env.DB.prepare(`
      DELETE FROM user_pack_cards WHERE user_id = ? AND pack_id = ? AND card_id = ?
    `).bind(userId, row.pack_id, row.card_id));
  }
  if (statements.length) await env.DB.batch(statements);
}

// "Dominic" - how someone is named in a notification
async function nameOf(env, userId) {
  try {
    const r = await env.DB.prepare(`SELECT username, display_name FROM user_profiles WHERE user_id = ?`).bind(userId).first();
    return r ? (r.display_name || r.username) : "Someone";
  } catch (e) { return "Someone"; }
}

async function findMember(env, username) {
  const name = String(username || "").trim().replace(/^@/, "");
  if (!name) throw new HttpError("Enter a username.");
  const member = await env.DB.prepare(`
    SELECT user_id, username, display_name FROM user_profiles
    WHERE username = ? COLLATE NOCASE
  `).bind(name).first();
  if (!member) throw new HttpError("No member with the username \"" + name.slice(0, 40) + "\".", 404);
  return member;
}

const cleanId = (value, max = 300) => {
  const s = String(value || "");
  if (!s || s.length > max) throw new HttpError("Missing card.");
  return s;
};

/* ---------- gifts ---------- */
async function giftsLeft(env, userId) {
  const row = await env.DB.prepare(`
    SELECT COUNT(*) AS n, MIN(created_at) AS oldest
    FROM card_gifts WHERE from_user = ? AND created_at > datetime('now', '-1 day')
  `).bind(userId).first();
  const used = row ? row.n : 0;
  return { left: Math.max(0, GIFT_LIMIT - used), nextAt: used >= 1 ? row.oldest : null };
}

async function doGift(env, userId, body) {
  const pack = cleanId(body.pack, 200);
  const card = cleanId(body.card);
  const member = await findMember(env, body.to);
  if (member.user_id === userId) throw new HttpError("You can't gift a card to yourself.");
  if (await isFavorite(env, userId, pack, card)) throw new HttpError("That card is in your Favorites, so it's locked. Take it out of your Favorites to gift it.");

  // reserve a gift slot first so two quick taps can't go over the limit
  const slot = await env.DB.prepare(`
    INSERT INTO card_gifts (from_user, to_user, pack_id, card_id) VALUES (?, ?, ?, ?)
  `).bind(userId, member.user_id, pack, card).run();
  const slotId = slot.meta?.last_row_id;
  const release = () => env.DB.prepare(`DELETE FROM card_gifts WHERE id = ?`).bind(slotId).run();

  const used = await env.DB.prepare(`
    SELECT COUNT(*) AS n FROM card_gifts WHERE from_user = ? AND created_at > datetime('now', '-1 day')
  `).bind(userId).first();
  if (used.n > GIFT_LIMIT) {
    await release();
    throw new HttpError(`You've used all ${GIFT_LIMIT} gifts for today. Try again later.`, 429);
  }

  if (!(await takeDuplicate(env, userId, pack, card))) {
    await release();
    throw new HttpError("You can only gift extra copies. You always keep one of each card.");
  }
  try {
    await giveCard(env, member.user_id, pack, card);
  } catch (e) {
    await giveCard(env, userId, pack, card);
    await release();
    throw e;
  }

  const after = await giftsLeft(env, userId);
  await notifyUser(env, member.user_id, { title: "You got a gift!", body: `${await nameOf(env, userId)} gifted you a card.`, url: "/packs/binder.html" });
  return { gifted: { pack, card, to: member.username }, giftsLeft: after.left, nextGiftAt: after.nextAt };
}

/* ---------- trade-in ---------- */
async function doTradeIn(env, userId, body, manifest) {
  const rarity = String(body.rarity || "").toLowerCase();
  if (!TRADE_IN_COST[rarity]) throw new HttpError("Pick Common, Rare or Legendary.");

  const pack = manifest.packs.find(p => p.id === body.pack);
  if (!pack) throw new HttpError("Unknown pack.");
  const cards = (pack.cards && pack.cards[rarity]) || [];
  if (!cards.length) throw new HttpError(`This pack has no ${rarity} cards.`);

  const rows = (await env.DB.prepare(`
    SELECT card_id, count FROM user_pack_cards WHERE user_id = ? AND pack_id = ? AND count > 0
  `).bind(userId, pack.id).all()).results || [];
  const owned = new Set(rows.map(r => r.card_id));

  // which cards could this trade give? (cards with no version first, then missing versions)
  const poolFor = (rar) => {
    const missingCards = [], missingVersions = [];
    for (const rel of ((pack.cards && pack.cards[rar]) || [])) {
      const keys = versionsOf(pack, rel).map(back => keyOf(rel, back));
      const have = keys.filter(k => owned.has(k));
      if (!have.length) missingCards.push(...keys);
      else missingVersions.push(...keys.filter(k => !owned.has(k)));
    }
    return missingCards.length ? missingCards : missingVersions;
  };

  // a finished set trades UP: 30 Common -> 1 Rare, 50 Rare -> 1 Legendary
  let cost = TRADE_IN_COST[rarity], rewardRarity = rarity;
  const up = UPGRADE[rarity];
  if (up && !poolFor(rarity).length) {
    if (!((pack.cards && pack.cards[up.to]) || []).length) {
      throw new HttpError(`You already own every ${rarity} card in this pack, and there are no ${up.to} cards to trade up to yet.`);
    }
    cost = up.cost;
    rewardRarity = up.to;
  }

  const favs = await favoriteKeys(env, userId);   // favorites are locked, so they are never used up
  const spare = rows
    .filter(r => rarityOf(r.card_id) === rarity && r.count > 1 && !isFramed(r.card_id) && !favs.has(pack.id + "|" + r.card_id))
    .sort((a, b) => b.count - a.count);
  const spareTotal = spare.reduce((n, r) => n + r.count - 1, 0);
  if (spareTotal < cost) {
    throw new HttpError(`You need ${cost} duplicate ${rarity} cards (you have ${spareTotal}).`);
  }

  const pool = poolFor(rewardRarity);
  if (!pool.length) throw new HttpError(`You already own every ${rewardRarity} card in this pack. Nothing to trade for!`);
  const reward = pool[Math.floor(Math.random() * pool.length)];

  // take the duplicates, starting with the cards you have the most extras of
  const taken = [];
  let need = cost;
  for (const row of spare) {
    if (need <= 0) break;
    const n = Math.min(row.count - 1, need);
    if (await takeDuplicate(env, userId, pack.id, row.card_id, n)) {
      taken.push([row.card_id, n]);
      need -= n;
    } else {
      for (const [card, amount] of taken) await giveCard(env, userId, pack.id, card, amount);
      throw new HttpError("Your collection changed while trading in. Try again.", 409);
    }
  }
  await giveCard(env, userId, pack.id, reward);
  return { reward: { pack: pack.id, card: reward, rarity: rewardRarity }, spent: cost, rarity };
}

/* ---------- Frame Maker ---------- */
// a framed copy comes with a random one of the album's backs, one they don't have framed yet while there are any left.
// "frame:showbiz" has the album's first back, "frame:showbiz:2" the second, and so on (same as FRAMES in packs-common.js)
async function pickFramed(env, userId, pack, rel, frame) {
  const all = versionsOf(pack, rel).map((b, i) => keyOf(rel, i ? `${frame}:${i + 1}` : frame));
  const fresh = [];
  for (const key of all) if (!(await getCount(env, userId, pack.id, key))) fresh.push(key);
  const pool = fresh.length ? fresh : all;
  return pool[Math.floor(Math.random() * pool.length)];
}
async function doFrame(env, userId, body, manifest) {
  if (!FRAME_MAKER_PUBLIC && userId !== OWNER_ID) throw new HttpError("The Frame Maker isn't open yet.", 403);
  const pack = manifest.packs.find(p => p.id === body.pack);
  if (!pack) throw new HttpError("Unknown pack.");
  const frames = Object.hasOwn(ALBUM_FRAMES, pack.id) ? ALBUM_FRAMES[pack.id] : [];
  if (!frames.length) throw new HttpError("This album doesn't have its own frame yet.");
  const frame = String(body.frame || "");
  if (!frames.includes(frame)) throw new HttpError("That frame can't be made in this album.");

  const rel = String(body.card || ""), rarity = rarityOf(rel), cost = FRAME_COST[rarity];
  if (!cost || !((pack.cards && pack.cards[rarity]) || []).includes(rel)) throw new HttpError("That card can't be framed.");

  const favs = await favoriteKeys(env, userId);
  const versions = [];
  for (const back of versionsOf(pack, rel)) {
    const key = keyOf(rel, back);
    versions.push({ key, count: await getCount(env, userId, pack.id, key), locked: favs.has(pack.id + "|" + key) });
  }
  const held = versions.filter(v => v.count > 0).length;
  if (held < versions.length) throw new HttpError(`You need every version of this card first (you have ${held} of ${versions.length}).`);
  const extras = versions.reduce((n, v) => n + (v.locked ? 0 : v.count - 1), 0);
  if (extras < cost) throw new HttpError(`You need ${cost} extra copies of this card (you have ${extras}).`);

  // take the extras, starting with the version you have the most of
  const taken = [];
  const undo = async () => { for (const [card, amount] of taken) await giveCard(env, userId, pack.id, card, amount); };
  let need = cost;
  for (const v of versions.sort((a, b) => b.count - a.count)) {
    const n = v.locked ? 0 : Math.min(v.count - 1, need);
    if (n <= 0) continue;
    if (!(await takeDuplicate(env, userId, pack.id, v.key, n))) {
      await undo();
      throw new HttpError("Your collection changed while framing. Try again.", 409);
    }
    taken.push([v.key, n]);
    need -= n;
  }
  const reward = await pickFramed(env, userId, pack, rel, frame);
  try { await giveCard(env, userId, pack.id, reward); } catch (e) { await undo(); throw e; }
  return { reward: { pack: pack.id, card: reward, rarity }, spent: cost };
}

/* ---------- trades ---------- */
async function doPropose(env, userId, body, manifest) {
  const member = await findMember(env, body.to);
  if (member.user_id === userId) throw new HttpError("You can't trade with yourself.");
  await normalize(env, member.user_id, manifest);
  const givePack = cleanId(body.givePack, 200), giveCard_ = cleanId(body.giveCard);
  const wantPack = cleanId(body.wantPack, 200), wantCard = cleanId(body.wantCard);

  if (await isFavorite(env, userId, givePack, giveCard_)) throw new HttpError("That card is in your Favorites, so it's locked. Take it out of your Favorites to trade it.");
  if (await isFavorite(env, member.user_id, wantPack, wantCard)) throw new HttpError(`That card is one of ${member.display_name || member.username}'s favorites, so it can't be traded.`);
  if ((await getCount(env, userId, givePack, giveCard_)) < 1 + keepOf(giveCard_)) {
    throw new HttpError("You can only offer extra copies. You always keep one of each card.");
  }
  if ((await getCount(env, member.user_id, wantPack, wantCard)) < 1 + keepOf(wantCard)) {
    throw new HttpError(`${member.display_name || member.username} doesn't have a spare copy of that card to trade.`);
  }

  const open = await env.DB.prepare(`
    SELECT COUNT(*) AS n FROM card_trades
    WHERE from_user = ? AND status = 'pending' AND created_at > datetime('now', ?)
  `).bind(userId, TRADE_EXPIRES).first();
  if (open.n >= MAX_PENDING_SENT) {
    throw new HttpError(`You already have ${MAX_PENDING_SENT} open trade offers. Cancel one first.`);
  }

  const same = await env.DB.prepare(`
    SELECT id FROM card_trades
    WHERE from_user = ? AND to_user = ? AND give_pack = ? AND give_card = ? AND want_pack = ? AND want_card = ?
      AND status = 'pending' AND created_at > datetime('now', ?)
  `).bind(userId, member.user_id, givePack, giveCard_, wantPack, wantCard, TRADE_EXPIRES).first();
  if (same) throw new HttpError("You already sent them that exact offer.");

  await env.DB.prepare(`
    INSERT INTO card_trades (from_user, to_user, give_pack, give_card, want_pack, want_card)
    VALUES (?, ?, ?, ?, ?, ?)
  `).bind(userId, member.user_id, givePack, giveCard_, wantPack, wantCard).run();
  await notifyUser(env, member.user_id, { title: "New trade offer", body: `${await nameOf(env, userId)} sent you a trade offer.`, url: "/packs/binder.html" });
  return { sentTo: member.username };
}

async function getTrade(env, id) {
  return env.DB.prepare(`SELECT * FROM card_trades WHERE id = ?`).bind(parseInt(id, 10) || 0).first();
}
const setStatus = (env, id, from, to) => env.DB.prepare(`
  UPDATE card_trades SET status = ?, resolved_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?
`).bind(to, id, from).run();

async function doAccept(env, userId, body) {
  const trade = await getTrade(env, body.id);
  if (!trade || trade.to_user !== userId) throw new HttpError("Trade not found.", 404);
  if (trade.status !== "pending") throw new HttpError("That trade is no longer open.");

  const fresh = await env.DB.prepare(`
    SELECT 1 AS ok FROM card_trades WHERE id = ? AND created_at > datetime('now', ?)
  `).bind(trade.id, TRADE_EXPIRES).first();
  if (!fresh) {
    await setStatus(env, trade.id, "pending", "expired");
    throw new HttpError("That offer has expired.");
  }

  if (await isFavorite(env, userId, trade.want_pack, trade.want_card)) throw new HttpError("They want a card that's in your Favorites. Take it out of your Favorites first if you'd like to trade it.");
  if (await isFavorite(env, trade.from_user, trade.give_pack, trade.give_card)) throw new HttpError("They've added the card they offered to their Favorites, so it can't be traded right now.");

  // claim it so it can only be accepted once
  const claim = await setStatus(env, trade.id, "pending", "accepted");
  if ((claim.meta?.changes || 0) !== 1) throw new HttpError("That trade is no longer open.");

  const abort = async (message) => {
    await env.DB.prepare(`UPDATE card_trades SET status = 'failed' WHERE id = ?`).bind(trade.id).run();
    throw new HttpError(message);
  };

  // their offered card leaves them...
  if (!(await takeDuplicate(env, trade.from_user, trade.give_pack, trade.give_card))) {
    await abort("They no longer have a spare copy of the card they offered, so the trade was cancelled.");
  }
  // ...and your card leaves you
  if (!(await takeDuplicate(env, userId, trade.want_pack, trade.want_card))) {
    await giveCard(env, trade.from_user, trade.give_pack, trade.give_card);
    await abort("You no longer have a spare copy of that card. Keep one and trade only extras.");
  }
  await giveCard(env, userId, trade.give_pack, trade.give_card);
  await giveCard(env, trade.from_user, trade.want_pack, trade.want_card);

  // note it in the community feed (never lets the trade fail)
  try {
    const who = await env.DB.prepare(`SELECT username FROM user_profiles WHERE user_id = ?`).bind(trade.from_user).first();
    await env.DB.prepare(`
      INSERT INTO card_activity (user_id, type, pack_id, card_id, detail) VALUES (?, 'trade', ?, ?, ?)
    `).bind(userId, trade.give_pack, trade.give_card, JSON.stringify({
      with: who ? who.username : null,
      gave: { pack: trade.want_pack, card: trade.want_card }
    })).run();
  } catch (e) { /* the community tables may not exist yet */ }

  await notifyUser(env, trade.from_user, { title: "Trade accepted!", body: `${await nameOf(env, userId)} accepted your trade offer.`, url: "/packs/binder.html" });
  return { traded: { got: { pack: trade.give_pack, card: trade.give_card }, gave: { pack: trade.want_pack, card: trade.want_card } } };
}

async function doDecline(env, userId, body) {
  const trade = await getTrade(env, body.id);
  if (!trade || trade.to_user !== userId) throw new HttpError("Trade not found.", 404);
  await setStatus(env, trade.id, "pending", "declined");
  return {};
}

async function doCancel(env, userId, body) {
  const trade = await getTrade(env, body.id);
  if (!trade || trade.from_user !== userId) throw new HttpError("Trade not found.", 404);
  await setStatus(env, trade.id, "pending", "cancelled");
  return {};
}

/* ---------- routes ---------- */
function fail(error) {
  const status = error instanceof HttpError
    ? error.status
    : /sign in|Authentication|token/i.test(error.message) ? 401 : 500;
  return Response.json({ success: false, error: error.message }, { status });
}

// GET: what the trading screens need (gifts left, open offers, recent gifts you received)
export async function onRequestGet({ request, env }) {
  try {
    const userId = await getUserId(request);
    await ensureBinderTables(env);

    // ?has=username -> which cards that member owns (used to show only cards they are missing)
    const has = new URL(request.url).searchParams.get("has");
    if (has) {
      const member = await findMember(env, has);
      const rows = (await env.DB.prepare(`
        SELECT pack_id, card_id, count FROM user_pack_cards WHERE user_id = ? AND count > 0 AND card_id != '~opened'
      `).bind(member.user_id).all()).results || [];
      const owned = {}, spares = {}, favs = await favoriteKeys(env, member.user_id);
      for (const r of rows) {
        (owned[r.pack_id] = owned[r.pack_id] || []).push(r.card_id);
        if (r.count > keepOf(r.card_id) && !favs.has(r.pack_id + "|" + r.card_id)) (spares[r.pack_id] = spares[r.pack_id] || []).push(r.card_id);
      }
      return Response.json({ success: true, owned, spares });
    }

    const gifts = await giftsLeft(env, userId);

    const me = await env.DB.prepare(`SELECT username FROM user_profiles WHERE user_id = ?`).bind(userId).first();

    const trades = (await env.DB.prepare(`
      SELECT t.id, t.give_pack, t.give_card, t.want_pack, t.want_card, t.created_at,
             t.from_user, t.to_user,
             fu.username AS from_username, fu.display_name AS from_name,
             tu.username AS to_username,   tu.display_name AS to_name
      FROM card_trades t
      JOIN user_profiles fu ON fu.user_id = t.from_user
      JOIN user_profiles tu ON tu.user_id = t.to_user
      WHERE t.status = 'pending' AND t.created_at > datetime('now', ?)
        AND (t.to_user = ? OR t.from_user = ?)
      ORDER BY t.id DESC
      LIMIT 60
    `).bind(TRADE_EXPIRES, userId, userId).all()).results || [];

    const clean = t => ({
      id: t.id, createdAt: t.created_at,
      givePack: t.give_pack, giveCard: t.give_card, wantPack: t.want_pack, wantCard: t.want_card,
      fromUsername: t.from_username, fromName: t.from_name, toUsername: t.to_username, toName: t.to_name
    });

    // trades you sent that were accepted or declined recently
    const resolved = (await env.DB.prepare(`
      SELECT t.id, t.status, t.give_pack, t.give_card, t.want_pack, t.want_card, t.resolved_at,
             tu.username AS to_username, tu.display_name AS to_name
      FROM card_trades t JOIN user_profiles tu ON tu.user_id = t.to_user
      WHERE t.from_user = ? AND t.status IN ('accepted','declined') AND t.resolved_at > datetime('now', '-7 days')
      ORDER BY t.id DESC LIMIT 20
    `).bind(userId).all()).results || [];

    const received = (await env.DB.prepare(`
      SELECT g.pack_id, g.card_id, g.created_at, fu.username, fu.display_name
      FROM card_gifts g JOIN user_profiles fu ON fu.user_id = g.from_user
      WHERE g.to_user = ? ORDER BY g.id DESC LIMIT 10
    `).bind(userId).all()).results || [];

    return Response.json({
      success: true,
      me: me ? me.username : null,
      giftLimit: GIFT_LIMIT,
      giftsLeft: gifts.left,
      nextGiftAt: gifts.nextAt,
      tradeInCost: TRADE_IN_COST,
      tradeInUpgrade: UPGRADE,
      incoming: trades.filter(t => t.to_user === userId).map(clean),
      outgoing: trades.filter(t => t.from_user === userId).map(clean),
      resolved: resolved.map(t => ({
        id: t.id, status: t.status, at: t.resolved_at,
        givePack: t.give_pack, giveCard: t.give_card, wantPack: t.want_pack, wantCard: t.want_card,
        toUsername: t.to_username, toName: t.to_name
      })),
      received: received.map(g => ({ pack: g.pack_id, card: g.card_id, at: g.created_at, from: g.display_name || g.username, fromUsername: g.username }))
    });
  } catch (error) {
    return fail(error);
  }
}

// POST { action: "gift" | "tradein" | "frame" | "propose" | "accept" | "decline" | "cancel", ... }
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();
    await ensureBinderTables(env);
    const manifest = await loadManifest(request);
    await normalize(env, userId, manifest);

    let result;
    switch (body.action) {
      case "gift":    result = await doGift(env, userId, body); break;
      case "tradein": result = await doTradeIn(env, userId, body, manifest); break;
      case "frame":   result = await doFrame(env, userId, body, manifest); break;
      case "propose": result = await doPropose(env, userId, body, manifest); break;
      case "accept":  result = await doAccept(env, userId, body); break;
      case "decline": result = await doDecline(env, userId, body); break;
      case "cancel":  result = await doCancel(env, userId, body); break;
      default: throw new HttpError("Unknown action.");
    }
    return Response.json({ success: true, ...result });
  } catch (error) {
    return fail(error);
  }
}
