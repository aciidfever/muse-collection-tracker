// Saves pulled cards to a member's collection. Used by the website (api/card-packs.js) and the Discord bot (api/discord.js),
// so a pull counts exactly the same way wherever the pack was opened.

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

// cards: { "Common/Common #1.png||Backs/Card Back #1.png": 1 }
export async function savePulls(env, url, userId, pack, cards) {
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
    const mf = await loadAlbum(env, url, pack);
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
      const type = card.endsWith("||frame:candy") ? "framed" : card.startsWith("Stickers/") ? "sticker" : null;
      if (type) events.push({ type, card });
    }
    if (events.length) {
      const recent = (await env.DB.prepare(`
        SELECT COUNT(*) AS n FROM card_activity WHERE user_id = ? AND created_at > datetime('now', '-1 hour')
      `).bind(userId).first())?.n || 0;
      // framed cards, finished sets and master sets are rare, so they are always recorded; the hourly cap is only for legendary/sticker spam
      const rare = events.filter(e => e.type === "framed" || e.type === "set" || e.type === "master");
      const list = recent < 25 ? [...rare, ...events.filter(e => !rare.includes(e))].slice(0, 3) : rare.slice(0, 3);
      if (list.length) {
        await env.DB.batch(list.map(e => env.DB.prepare(`
          INSERT INTO card_activity (user_id, type, pack_id, card_id) VALUES (?, ?, ?, ?)
        `).bind(userId, e.type, pack, e.card)));
      }
    }
  } catch (e) { /* the community tables may not exist yet */ }
}
