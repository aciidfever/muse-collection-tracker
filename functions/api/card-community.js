import { ensureBinderTables, favoriteKeys } from "../lib/card-favorites.js";
const CLERK_ISSUER = "https://rare-flamingo-7491.clerk.accounts.dev";
const JWKS_URL = `${CLERK_ISSUER}/.well-known/jwks.json`;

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

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Invalid token algorithm");
  }

  const response = await fetch(JWKS_URL);
  if (!response.ok) throw new Error("Could not load signing keys");

  const jwks = await response.json();
  const jwk = jwks.keys.find(key => key.kid === header.kid);
  if (!jwk) throw new Error("Signing key not found");

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    decodeBase64Url(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  );

  const now = Math.floor(Date.now() / 1000);

  if (
    !valid ||
    claims.iss !== CLERK_ISSUER ||
    !claims.sub ||
    !claims.exp ||
    claims.exp <= now ||
    (claims.nbf && claims.nbf > now) ||
    (claims.azp && claims.azp !== expectedOrigin)
  ) {
    throw new Error("Authentication failed");
  }

  return claims.sub;
}

async function getUserId(request) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Please sign in first.");
  return verifyClerkToken(token, new URL(request.url).origin);
}

// Like getUserId, but returns null instead of throwing (for pages anyone can open).
async function maybeUserId(request) {
  try { return await getUserId(request); } catch (e) { return null; }
}

class HttpError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const MAX_SHOWCASE = 6;
const MAX_LIST = 1000;
const PAGE = 48;

const clean = (v, max = 300) => {
  const s = String(v || "");
  if (!s || s.length > max) throw new HttpError("Missing card.");
  return s;
};

function fail(error) {
  const status = error instanceof HttpError
    ? error.status
    : /sign in|Authentication|token/i.test(error.message) ? 401 : 500;
  // if the community tables haven't been created yet, say so plainly
  const msg = /no such table/i.test(error.message)
    ? "The community tables haven't been set up yet."
    : error.message;
  return Response.json({ success: false, error: msg }, { status });
}

const json = data => Response.json({ success: true, ...data });

/* ---------- reading ---------- */

/* ---------- the collector directory counts cards the same way the profile page does ---------- */
const RARITIES = ["common", "rare", "legendary", "sticker", "lyrics"];
const rarityOf = rel => { const r = rel.split("/")[0].toLowerCase(); return r === "stickers" ? "sticker" : r; };

async function loadManifest(env, url) {
  try {
    const u = new URL("/packs/packs.json", url);
    const r = env.ASSETS ? await env.ASSETS.fetch(u) : await fetch(u);
    if (!r.ok) return null;
    const m = await r.json();
    return Array.isArray(m.packs) ? m.packs : null;
  } catch (e) { return null; }
}

// packId -> Map(card id as stored -> card path), only for cards that really exist in a real album
function validCards(packs) {
  const map = new Map();
  for (const p of packs) {
    if (p.soon || p.virtual) continue;
    const cards = RARITIES.flatMap(r => (p.cards && p.cards[r]) || []);
    if (!cards.length) continue;
    const m = new Map();
    for (const rel of cards) {
      const r = rarityOf(rel);
      const vs = (r === "sticker" || r === "lyrics") ? [(p.stickerBacks && p.stickerBacks[rel]) || null] : (p.backs && p.backs.length ? p.backs : [null]);
      vs.forEach((b, i) => { m.set(b ? rel + "||" + b : rel, rel); if (i === 0 && b) m.set(rel, rel); });
    }
    map.set(p.id, m);
  }
  return map;
}

/* ---------- wishlist: which versions of a card a person is still missing ---------- */
const backsOf = (p, rel) => {
  const r = rarityOf(rel);
  return (r === "sticker" || r === "lyrics") ? [(p.stickerBacks && p.stickerBacks[rel]) || null] : (p.backs && p.backs.length ? p.backs : [null]);
};
// returns the version keys (card, or card||back) not owned yet, or null when the album is unknown
function missingVersions(packs, packCounts, packId, rel) {
  const p = packs && packs.find(x => x.id === packId);
  if (!p) return null;
  const mine = packCounts || {};
  const out = [];
  backsOf(p, rel).forEach((b, i) => {
    const key = b ? rel + "||" + b : rel;
    let n = mine[key] || 0;
    if (i === 0 && b) n += mine[rel] || 0;   // cards collected before backs were tracked
    if (n <= 0) out.push(key);
  });
  return out;
}
// how many copies someone holds of the exact version on their trade list (key is card, or card||back)
function versionHeld(packs, packCounts, packId, key) {
  const mine = packCounts || {};
  const [rel, back] = String(key).split("||");
  if (!back) { let n = 0; for (const [k, v] of Object.entries(mine)) if (k === rel || k.startsWith(rel + "||")) n += v; return n; }
  let n = mine[key] || 0;
  const p = packs && packs.find(x => x.id === packId);
  if (p && backsOf(p, rel)[0] === back) n += mine[rel] || 0;   // cards collected before backs were tracked
  return n;
}
// a card they no longer have an extra of comes off the trade list by itself
async function dropTrade(env, userId, list) {
  for (const d of list) {
    try { await env.DB.prepare("DELETE FROM card_profile_items WHERE user_id = ? AND kind = 'trade' AND pack_id = ? AND card_id = ?").bind(userId, d.pack, d.card).run(); } catch (e) { /* try again next time */ }
  }
}

// a card whose versions are all owned comes off the wishlist by itself
async function dropCompleted(env, userId, done) {
  for (const d of done) {
    try { await env.DB.prepare("DELETE FROM card_profile_items WHERE user_id = ? AND kind = 'want' AND pack_id = ? AND card_id = ?").bind(userId, d.pack, d.card).run(); } catch (e) { /* try again next time */ }
  }
}

async function directory(env, url) {
  const packs = await loadManifest(env, url);
  if (!packs) return directorySql(env, url);
  const valid = validCards(packs);
  const q = String(url.searchParams.get("q") || "").trim().slice(0, 40).replace(/[%_]/g, "");
  const page = Math.max(0, parseInt(url.searchParams.get("page"), 10) || 0);
  const binds = [];
  let where = "up.is_public = 1";
  if (q) { where += " AND (up.username LIKE ? OR up.display_name LIKE ?)"; binds.push(`%${q}%`, `%${q}%`); }
  const rows = (await env.DB.prepare(`
    SELECT up.user_id, up.username, up.display_name, up.avatar_url, c.pack_id, c.card_id, c.count, c.updated_at
    FROM user_profiles up JOIN user_pack_cards c ON c.user_id = up.user_id
    WHERE ${where} AND c.count > 0
  `).bind(...binds).all()).results || [];
  const users = new Map();
  for (const r of rows) {
    let u = users.get(r.user_id);
    if (!u) users.set(r.user_id, u = { username: r.username, name: r.display_name || r.username, avatar: r.avatar_url, total: 0, opened: 0, uniq: new Set(), leg: new Set(), lastActive: "" });
    if (String(r.updated_at || "") > u.lastActive) u.lastActive = String(r.updated_at);
    const m = valid.get(r.pack_id);
    if (!m) continue;
    if (r.card_id === "~opened") { u.opened += r.count; continue; }
    const rel = m.get(r.card_id);
    if (rel === undefined) continue;
    u.total += r.count;
    const k = r.pack_id + "|" + rel;
    u.uniq.add(k);
    if (rarityOf(rel) === "legendary") u.leg.add(k);
  }
  let list = [...users.values()].filter(u => u.total > 0 || u.opened > 0).map(u => ({
    username: u.username, name: u.name, avatar: u.avatar, total: u.total, opened: u.opened, legendary: u.leg.size, versions: u.uniq.size, lastActive: u.lastActive
  }));
  const by = url.searchParams.get("sort");
  const nameCmp = (a, b) => a.username.toLowerCase().localeCompare(b.username.toLowerCase());
  list.sort(by === "packs" ? (a, b) => b.opened - a.opened || nameCmp(a, b)
    : by === "legendary" ? (a, b) => b.legendary - a.legendary || b.total - a.total || nameCmp(a, b)
    : by === "recent" ? (a, b) => (b.lastActive > a.lastActive ? 1 : b.lastActive < a.lastActive ? -1 : 0)
    : by === "name" ? nameCmp
    : (a, b) => b.total - a.total || nameCmp(a, b));
  const slice = list.slice(page * PAGE, page * PAGE + PAGE + 1);
  return json({ more: slice.length > PAGE, collectors: slice.slice(0, PAGE) });
}

// the collector directory: public members who have cards
async function directorySql(env, url) {
  const q = String(url.searchParams.get("q") || "").trim().slice(0, 40).replace(/[%_]/g, "");
  const page = Math.max(0, parseInt(url.searchParams.get("page"), 10) || 0);
  const sorts = {
    cards: "total DESC",
    packs: "opened DESC",
    legendary: "legendary DESC, total DESC",
    recent: "last_active DESC",
    name: "up.username COLLATE NOCASE ASC"
  };
  const order = sorts[url.searchParams.get("sort")] || sorts.cards;
  const binds = [];
  let where = "up.is_public = 1";
  if (q) { where += " AND (up.username LIKE ? OR up.display_name LIKE ?)"; binds.push(`%${q}%`, `%${q}%`); }
  binds.push(PAGE + 1, page * PAGE);
  const rows = (await env.DB.prepare(`
    SELECT up.username, up.display_name, up.avatar_url,
      SUM(CASE WHEN c.card_id != '~opened' THEN c.count ELSE 0 END) AS total,
      SUM(CASE WHEN c.card_id = '~opened' AND c.pack_id != 'Lyrics Pack' THEN c.count ELSE 0 END) AS opened,
      COUNT(DISTINCT CASE WHEN c.card_id LIKE 'Legendary/%' AND c.count > 0 THEN c.pack_id || '|' || substr(c.card_id, 1, instr(c.card_id || '||', '||') - 1) END) AS legendary,
      COUNT(DISTINCT CASE WHEN c.card_id != '~opened' AND c.count > 0 THEN c.pack_id || '|' || substr(c.card_id, 1, instr(c.card_id || '||', '||') - 1) END) AS versions,
      MAX(c.updated_at) AS last_active
    FROM user_profiles up
    JOIN user_pack_cards c ON c.user_id = up.user_id
    WHERE ${where}
    GROUP BY up.user_id
    HAVING total > 0 OR opened > 0
    ORDER BY ${order}
    LIMIT ? OFFSET ?
  `).bind(...binds).all()).results || [];
  return json({
    more: rows.length > PAGE,
    collectors: rows.slice(0, PAGE).map(r => ({
      username: r.username, name: r.display_name || r.username, avatar: r.avatar_url,
      total: r.total || 0, opened: r.opened || 0, legendary: r.legendary || 0, versions: r.versions || 0,
      lastActive: r.last_active
    }))
  });
}

// recent legendary pulls, sticker pulls and trades from public collectors
async function feed(env) {
  const rows = (await env.DB.prepare(`
    SELECT a.id, a.type, a.pack_id, a.card_id, a.detail, a.created_at,
           up.username, up.display_name, up.avatar_url
    FROM card_activity a
    JOIN user_profiles up ON up.user_id = a.user_id
    WHERE up.is_public = 1 AND a.type != 'legendary'
    ORDER BY a.id DESC LIMIT 60
  `).all()).results || [];
  return json({
    items: rows.map(r => ({
      id: r.id, type: r.type, pack: r.pack_id, card: r.card_id, at: r.created_at,
      detail: safeJson(r.detail), username: r.username, name: r.display_name || r.username, avatar: r.avatar_url
    }))
  });
}

function safeJson(s) { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }

// the trade board: what people want, or have spare to trade
async function board(env, url, viewerId) {
  const kind = url.searchParams.get("kind") === "want" ? "want" : "trade";
  const pack = String(url.searchParams.get("pack") || "").slice(0, 200);
  const binds = [kind];
  let where = "i.kind = ? AND up.is_public = 1";
  if (pack) { where += " AND i.pack_id = ?"; binds.push(pack); }
  binds.push(120);
  const rows = (await env.DB.prepare(`
    SELECT i.pack_id, i.card_id, i.created_at, up.user_id, up.username, up.display_name, up.avatar_url,
      (SELECT COALESCE(SUM(c.count), 0) FROM user_pack_cards c
         WHERE c.user_id = i.user_id AND c.pack_id = i.pack_id
           AND (c.card_id = i.card_id OR substr(c.card_id, 1, length(i.card_id) + 2) = i.card_id || '||')) AS held
    FROM card_profile_items i
    JOIN user_profiles up ON up.user_id = i.user_id
    WHERE ${where}
    ORDER BY i.created_at DESC, i.rowid DESC
    LIMIT ?
  `).bind(...binds).all()).results || [];
  // a trade-list card only counts while they still have a spare
  let items = rows.filter(r => kind === "want" || r.held > (String(r.card_id).includes("||frame:") ? 0 : 1));
  const missing = new Map();   // row -> versions the wisher still needs
  if (items.length) {
    const packs = await loadManifest(env, url);
    if (packs) {
      const ids = [...new Set(items.map(r => r.user_id))];
      const have = new Map();
      for (let n = 0; n < ids.length; n += 50) {
        const part = ids.slice(n, n + 50);
        const got = (await env.DB.prepare(`SELECT user_id, pack_id, card_id, count FROM user_pack_cards WHERE count > 0 AND user_id IN (${part.map(() => "?").join(",")})`).bind(...part).all()).results || [];
        for (const g of got) {
          if (!have.has(g.user_id)) have.set(g.user_id, {});
          const byPack = have.get(g.user_id);
          (byPack[g.pack_id] = byPack[g.pack_id] || {})[g.card_id] = g.count;
        }
      }
      const done = new Map(), spent = new Map();
      items = items.filter(r => {
        if (kind === "trade") {
          if (versionHeld(packs, (have.get(r.user_id) || {})[r.pack_id], r.pack_id, r.card_id) > (String(r.card_id).includes("||frame:") ? 0 : 1)) return true;
          (spent.get(r.user_id) || spent.set(r.user_id, []).get(r.user_id)).push({ pack: r.pack_id, card: r.card_id });
          return false;
        }
        const m = missingVersions(packs, (have.get(r.user_id) || {})[r.pack_id], r.pack_id, r.card_id);
        if (m && !m.length) { (done.get(r.user_id) || done.set(r.user_id, []).get(r.user_id)).push({ pack: r.pack_id, card: r.card_id }); return false; }
        if (m) missing.set(r, m);
        return true;
      });
      for (const [uid, list] of done) await dropCompleted(env, uid, list);
      for (const [uid, list] of spent) await dropTrade(env, uid, list);
    }
  }
  return json({
    kind,
    items: items.map(r => ({
      pack: r.pack_id, card: r.card_id, at: r.created_at,
      username: r.username, name: r.display_name || r.username, avatar: r.avatar_url,
      mine: !!viewerId && r.user_id === viewerId,
      ...(missing.has(r) ? { missing: missing.get(r) } : {})
    }))
  });
}

// one collector's profile
async function profile(env, url, viewerId) {
  let user;
  const name = String(url.searchParams.get("u") || "").trim().replace(/^@/, "");
  if (name) {
    user = await env.DB.prepare(`
      SELECT user_id, username, display_name, avatar_url, bio, is_public, created_at FROM user_profiles
      WHERE username = ? COLLATE NOCASE
    `).bind(name).first();
  } else if (viewerId) {
    user = await env.DB.prepare(`
      SELECT user_id, username, display_name, avatar_url, bio, is_public, created_at FROM user_profiles WHERE user_id = ?
    `).bind(viewerId).first();
  } else {
    throw new HttpError("Sign in to see your own profile.", 401);
  }
  if (!user) throw new HttpError("We couldn't find that collector.", 404);
  const isMe = !!viewerId && user.user_id === viewerId;
  if (!user.is_public && !isMe) throw new HttpError("This collector's profile is private.", 403);

  const rows = (await env.DB.prepare(`
    SELECT pack_id, card_id, count FROM user_pack_cards WHERE user_id = ? AND count > 0
  `).bind(user.user_id).all()).results || [];
  const counts = {};
  for (const r of rows) (counts[r.pack_id] = counts[r.pack_id] || {})[r.card_id] = r.count;

  let items = [], activity = [];
  try {
    items = (await env.DB.prepare(`
      SELECT kind, pack_id, card_id, position FROM card_profile_items WHERE user_id = ? ORDER BY kind, position, rowid
    `).bind(user.user_id).all()).results || [];
    activity = (await env.DB.prepare(`
      SELECT id, type, pack_id, card_id, detail, created_at FROM card_activity WHERE user_id = ? AND type != 'legendary' ORDER BY id DESC LIMIT 12
    `).bind(user.user_id).all()).results || [];
  } catch (e) { if (!/no such table/i.test(e.message)) throw e; }

  const pick = kind => items.filter(i => i.kind === kind).map(i => ({ pack: i.pack_id, card: i.card_id }));
  const owns = (pack, card) => {
    const mine = counts[pack] || {};
    let n = 0;
    for (const [k, v] of Object.entries(mine)) if (k === card || k.startsWith(card + "||")) n += v;
    return n;
  };

  let trades = 0, gifts = 0;
  try {
    trades = (await env.DB.prepare(`
      SELECT COUNT(*) AS n FROM card_trades WHERE status = 'accepted' AND (from_user = ? OR to_user = ?)
    `).bind(user.user_id, user.user_id).first())?.n || 0;
    gifts = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM card_gifts WHERE from_user = ?`).bind(user.user_id).first())?.n || 0;
  } catch (e) { /* tables from an earlier step may not exist */ }

  // trade list: only the exact version they set, and only while they still have an extra
  let trades_ = pick("trade");
  if (trades_.length) {
    const pl = await loadManifest(env, url);
    const spentItems = [];
    trades_ = trades_.filter(t => {
      if (versionHeld(pl, counts[t.pack], t.pack, t.card) > (String(t.card).includes("||frame:") ? 0 : 1)) return true;
      spentItems.push(t); return false;
    });
    if (spentItems.length) await dropTrade(env, user.user_id, spentItems);
  }

  // wishlist: show only the versions still missing, and clear cards that are now complete
  let wants = pick("want");
  const packsList = wants.length ? await loadManifest(env, url) : null;
  if (packsList) {
    const done = [];
    wants = wants.filter(w => {
      const m = missingVersions(packsList, counts[w.pack], w.pack, w.card);
      if (m && !m.length) { done.push(w); return false; }
      if (m) w.missing = m;
      return true;
    });
    if (done.length) await dropCompleted(env, user.user_id, done);
  }

  return json({
    user: {
      username: user.username, name: user.display_name || user.username, avatar: user.avatar_url,
      bio: user.bio || "", isPublic: !!user.is_public, isMe, since: user.created_at
    },
    counts,
    showcase: pick("showcase").filter(i => owns(i.pack, i.card) > 0),
    main: (() => {
      const up = pick("main_up").filter(i => owns(i.pack, i.card) > 0).slice(0, 6);
      const side = pick("main_side").filter(i => owns(i.pack, i.card) > 0).slice(0, 4);
      return side.length && !up.length ? { mode: "side", items: side } : { mode: up.length ? "up" : null, items: up };
    })(),
    want: wants,
    trade: trades_,
    stats: { trades, gifts },
    activity: activity.map(a => ({ type: a.type, pack: a.pack_id, card: a.card_id, at: a.created_at, detail: safeJson(a.detail) }))
  });
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const viewerId = await maybeUserId(request);
    switch (url.searchParams.get("action")) {
      case "directory": return await directory(env, url);
      case "feed": return await feed(env);
      case "board": return await board(env, url, viewerId);
      case "profile": return await profile(env, url, viewerId);
      default: throw new HttpError("Unknown request.");
    }
  } catch (error) {
    return fail(error);
  }
}

/* ---------- writing (signed in) ---------- */

async function ownsCard(env, userId, pack, card, atLeast, cache) {
  let rows = cache && cache.get(pack);
  if (!rows) {
    rows = (await env.DB.prepare(`
      SELECT card_id, count FROM user_pack_cards WHERE user_id = ? AND pack_id = ? AND count > 0 AND card_id != '~opened'
    `).bind(userId, pack).all()).results || [];
    if (cache) cache.set(pack, rows);
  }
  const n = rows.filter(r => r.card_id === card || r.card_id.startsWith(card + "||")).reduce((s, r) => s + r.count, 0);
  return n >= atLeast;
}

// replace one of your three lists
async function saveList(env, userId, kind, rawItems) {
  if (!["showcase", "want", "trade", "main_up", "main_side"].includes(kind)) throw new HttpError("Unknown list.");
  const max = kind === "main_side" ? 4 : (kind === "showcase" || kind === "main_up") ? MAX_SHOWCASE : MAX_LIST;
  const seen = new Set(), items = [], owned = new Map();
  let favs = new Set();
  if (kind === "trade") { await ensureBinderTables(env); favs = await favoriteKeys(env, userId); }
  for (const it of (Array.isArray(rawItems) ? rawItems : []).slice(0, max * 2)) {
    const pack = clean(it && it.pack, 200), card = clean(it && it.card);
    const key = pack + "\u0000" + card;
    if (seen.has(key)) continue;
    seen.add(key);
    if ((kind === "showcase" || kind.startsWith("main_")) && !(await ownsCard(env, userId, pack, card, 1, owned))) throw new HttpError("You can only show cards you own.");
    if (kind === "trade" && !(await ownsCard(env, userId, pack, card, card.includes("||frame:") ? 1 : 2, owned))) throw new HttpError("Only cards you have a spare copy of can go on your trade list.");
    if (favs.has(pack + "|" + card)) throw new HttpError("Cards in your Favorites are locked, so they can't go on your trade list.");
    items.push({ pack, card });
    if (items.length >= max) break;
  }
  // cards that were already on the list keep the date they were added, so the newest additions stay on top
  const before = (await env.DB.prepare(`SELECT pack_id, card_id, created_at FROM card_profile_items WHERE user_id = ? AND kind = ?`).bind(userId, kind).all()).results || [];
  const addedAt = new Map(before.map(r => [r.pack_id + "\u0000" + r.card_id, r.created_at]));
  const statements = [env.DB.prepare(`DELETE FROM card_profile_items WHERE user_id = ? AND kind = ?`).bind(userId, kind)];
  items.forEach((it, i) => statements.push(env.DB.prepare(`
    INSERT INTO card_profile_items (user_id, kind, pack_id, card_id, position, created_at) VALUES (?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))
  `).bind(userId, kind, it.pack, it.card, i, addedAt.get(it.pack + "\u0000" + it.card) || null)));
  await env.DB.batch(statements);
  return { saved: items.length };
}

export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();
    let result;
    switch (body.action) {
      case "list": result = await saveList(env, userId, String(body.kind || ""), body.items); break;
      default: throw new HttpError("Unknown action.");
    }
    return json(result);
  } catch (error) {
    return fail(error);
  }
}
