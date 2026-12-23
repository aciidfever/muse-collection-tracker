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

// GET with no parameters: the signed-in user's cards.
// GET ?pack=...&card=...: who owns that card (public profiles only).
export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const pack = url.searchParams.get("pack");
    const card = url.searchParams.get("card");

    if (pack && card) {
      const owners = await env.DB.prepare(`
        SELECT up.username, up.display_name, up.avatar_url, c.count
        FROM user_pack_cards c
        JOIN user_profiles up ON up.user_id = c.user_id
        WHERE c.pack_id = ? AND c.card_id = ? AND c.count > 0
          AND up.is_public = 1
        ORDER BY up.username COLLATE NOCASE
      `).bind(pack, card).all();

      return Response.json({ success: true, owners: owners.results || [] });
    }

    const userId = await getUserId(request);

    const rows = await env.DB.prepare(`
      SELECT pack_id, card_id, count
      FROM user_pack_cards
      WHERE user_id = ? AND count > 0
    `).bind(userId).all();

    const counts = {};
    for (const row of rows.results || []) {
      (counts[row.pack_id] = counts[row.pack_id] || {})[row.card_id] = row.count;
    }

    return Response.json({ success: true, counts });
  } catch (error) {
    return Response.json(
      { success: false, error: error.message },
      { status: /sign in|Authentication|token/i.test(error.message) ? 401 : 500 }
    );
  }
}

async function loadAlbum(env, url, packId) {
  const u = new URL("/packs/packs.json", url);
  const r = env.ASSETS ? await env.ASSETS.fetch(u) : await fetch(u);
  if (!r.ok) return null;
  const m = await r.json();
  const p = Array.isArray(m.packs) && m.packs.find(x => x.id === packId);
  return p && !p.soon && !p.virtual ? p : null;
}
// has the album's set (every card) / master set (every card in every version) been finished?
function albumDone(p, counts) {
  const owned = k => (counts[k] || 0) > 0;
  let cards = 0, set = true, master = true;
  for (const rar of Object.keys(p.cards || {})) {
    for (const rel of p.cards[rar] || []) {
      cards++;
      const sticky = rar === "sticker" || rar === "lyrics";
      const backs = sticky ? [(p.stickerBacks && p.stickerBacks[rel]) || null] : (p.backs && p.backs.length ? p.backs : [null]);
      const has = backs.map((b, i) => b ? (owned(rel + "||" + b) || (i === 0 && owned(rel))) : owned(rel));
      if (!has.some(Boolean)) set = false;
      if (!has.every(Boolean)) master = false;
    }
  }
  return { set: cards > 0 && set, master: cards > 0 && master };
}

// POST { pack: "Pack name", cards: { "Common/Common #1.png": 1 } } adds pulls.
export async function onRequestPost({ request, env }) {
  try {
    const userId = await getUserId(request);
    const body = await request.json();
    const pack = String(body.pack || "").slice(0, 200);
    const cards = body.cards && typeof body.cards === "object" ? body.cards : {};

    if (!pack) throw new Error("Missing pack");

    const entries = Object.entries(cards).slice(0, 200);
    const statements = [];

    for (const [card, amount] of entries) {
      const n = Math.min(Math.max(parseInt(amount, 10) || 0, 0), 50);
      if (!n || !card || card.length > 300) continue;

      statements.push(
        env.DB.prepare(`
          INSERT INTO user_pack_cards (user_id, pack_id, card_id, count)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(user_id, pack_id, card_id)
          DO UPDATE SET count = count + excluded.count,
                        updated_at = CURRENT_TIMESTAMP
        `).bind(userId, pack, card, n)
      );
    }

    // what they owned in this album before this pull (to spot a finished set)
    let before = null, album = null;
    try {
      const mf = await loadAlbum(env, request.url, pack);
      if (mf) {
        album = mf;
        const rs = (await env.DB.prepare(`SELECT card_id, count FROM user_pack_cards WHERE user_id = ? AND pack_id = ? AND count > 0`).bind(userId, pack).all()).results || [];
        before = {};
        for (const r of rs) before[r.card_id] = r.count;
      }
    } catch (e) { before = null; }

    if (statements.length) await env.DB.batch(statements);

    // remember rare moments for the community feed (this can never make a pull fail)
    try {
      const events = [];
      if (album && before) {
        const after = { ...before };
        for (const [card, amount] of entries) {
          const n = Math.min(Math.max(parseInt(amount, 10) || 0, 0), 50);
          if (n && card && card.length <= 300) after[card] = (after[card] || 0) + n;
        }
        const was = albumDone(album, before), now = albumDone(album, after);
        if (now.master && !was.master) events.push({ type: "master", card: "" });
        if (now.set && !was.set) events.push({ type: "set", card: "" });
      }
      for (const [card, amount] of entries) {
        if ((parseInt(amount, 10) || 0) < 1 || !card || card.length > 300) continue;
        const type = card.endsWith("||frame:candy") ? "framed" : card.startsWith("Legendary/") ? "legendary" : card.startsWith("Stickers/") ? "sticker" : null;
        if (type) events.push({ type, card });
      }
      if (events.length) {
        const recent = (await env.DB.prepare(`
          SELECT COUNT(*) AS n FROM card_activity WHERE user_id = ? AND created_at > datetime('now', '-1 hour')
        `).bind(userId).first())?.n || 0;
        // framed cards, finished sets and master sets are rare, so they are always recorded; the hourly cap is only for legendary/sticker spam
        const rare = events.filter(e => e.type === "framed" || e.type === "set" || e.type === "master");
        const list = recent < 12 ? [...rare, ...events.filter(e => !rare.includes(e))].slice(0, 3) : rare.slice(0, 3);
        if (list.length) {
          await env.DB.batch(list.map(e => env.DB.prepare(`
            INSERT INTO card_activity (user_id, type, pack_id, card_id) VALUES (?, ?, ?, ?)
          `).bind(userId, e.type, pack, e.card)));
        }
      }
    } catch (e) { /* the community tables may not exist yet */ }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json(
      { success: false, error: error.message },
      { status: /sign in|Authentication|token/i.test(error.message) ? 401 : 500 }
    );
  }
}
