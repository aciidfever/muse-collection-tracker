/* Shared code for the Community and Profile pages. Needs packs-common.js (PM) loaded first. */
const CM = (() => {
  const esc = PM.esc;
  let manifest = null;

  async function loadPacks() {
    if (manifest) return manifest;
    const r = await fetch("/packs/packs.json", { cache: "no-cache" });
    manifest = (await r.json()).packs || [];
    return manifest;
  }
  const packById = id => (manifest || []).find(p => p.id === id);
  // the collecting packs (no coming-soon albums, no virtual packs like the Lyrics Pack)
  const realPacks = () => (manifest || []).filter(p => !p.soon && !p.virtual && PM.totalCards(p));

  async function api(query, body) {
    await PM.ready();
    const headers = {};
    if (PM.isSignedIn()) { const t = await PM.token(); if (t) headers.Authorization = "Bearer " + t; }
    let opts = { headers };
    if (body) { headers["Content-Type"] = "application/json"; opts = { method: "POST", headers, body: JSON.stringify(body) }; }
    const r = await fetch("/api/card-community" + (query || ""), opts);
    let data = {};
    try { data = await r.json(); } catch (e) {}
    if (!r.ok || !data.success) { const err = new Error(data.error || "Something went wrong."); err.status = r.status; throw err; }
    return data;
  }

  // "Rel/path.jpg||Backs/x.jpg" -> { rel, back }
  const split = key => { const i = String(key).indexOf("||"); return i < 0 ? { rel: key, back: null } : { rel: key.slice(0, i), back: key.slice(i + 2) }; };

  function timeAgo(s) {
    if (!s) return "";
    const t = new Date(String(s).replace(" ", "T") + "Z").getTime();
    if (!t) return "";
    const m = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (m < 1) return "just now";
    if (m < 60) return m + (m === 1 ? " min ago" : " mins ago");
    const h = Math.round(m / 60);
    if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
    const d = Math.round(h / 24);
    if (d < 30) return d + (d === 1 ? " day ago" : " days ago");
    return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function avatar(url, name, cls, username) {
    const initial = esc(((name || "M").trim().charAt(0) || "M").toUpperCase());
    if (url && /^https?:\/\//i.test(url)) return `<span class="cm-avatar ${cls || ""}"><img ${username ? `data-frame-user="${esc(username)}" ` : ""}src="${esc(url)}" alt="" onerror="this.parentNode.textContent='${initial}'"></span>`;
    return `<span class="cm-avatar ${cls || ""}">${initial}</span>`;
  }

  /* ---------- counting someone's collection (counts = { packId: { cardKey: n } }) ---------- */
  function ownedVersion(pc, rel, back, i) {
    let n = pc[PM.keyOf(rel, back)] || 0;
    if (i === 0 && back) n += pc[rel] || 0;   // cards collected before backs were tracked
    return n;
  }
  // framed copies count as copies, but are never part of the master set
  const framedOf = (pc, rel) => ["common", "rare", "legendary"].includes(PM.rarityOf(rel)) ? PM.FRAME_IDS.reduce((n, id) => n + (pc[PM.keyOf(rel, id)] || 0), 0) : 0;
  const copies = (pc, rel, p) => PM.baseVersionsOf(p, rel).reduce((n, b, i) => n + ownedVersion(pc, rel, b, i), 0) + framedOf(pc, rel);

  function statsFor(counts, extra) {
    const packs = realPacks();
    const out = { totals: { common: 0, rare: 0, legendary: 0, sticker: 0, lyrics: 0 }, cards: 0, unique: 0, uniqueTotal: 0, master: 0, masterTotal: 0, opened: 0, byRarity: { common: 0, rare: 0, legendary: 0, sticker: 0, lyrics: 0 }, albums: [], trades: (extra && extra.trades) || 0, gifts: (extra && extra.gifts) || 0 };
    for (const p of packs) {
      const pc = counts[p.id] || {};
      out.opened += pc["~opened"] || 0;
      const cards = PM.allCards(p);
      let owned = 0, mOwned = 0, mTotal = 0;
      for (const rel of cards) {
        const tr = PM.rarityOf(rel); if (out.totals[tr] !== undefined) out.totals[tr]++;
        const vs = PM.baseVersionsOf(p, rel);
        let any = false;
        vs.forEach((b, i) => { const n = ownedVersion(pc, rel, b, i); mTotal++; if (n > 0) { mOwned++; any = true; out.cards += n; } });
        { const fr = framedOf(pc, rel); if (fr > 0) { any = true; out.cards += fr; } }
        if (any) { owned++; const r = PM.rarityOf(rel); if (out.byRarity[r] !== undefined) out.byRarity[r]++; }
      }
      out.unique += owned; out.uniqueTotal += cards.length;
      out.master += mOwned; out.masterTotal += mTotal;
      // "ultimate": every version of every card, and every version in every one of the album's frames
      const uTotal = PM.ultimateTotal(p), uOwned = mOwned + PM.framedHeld(p, pc);
      out.albums.push({ pack: p, owned, total: cards.length, mOwned, mTotal, uTotal, uOwned, ultimateDone: uTotal > mTotal && uOwned === uTotal, complete: cards.length > 0 && owned === cards.length, masterDone: mTotal > 0 && mOwned === mTotal, opened: pc["~opened"] || 0 });
    }
    return out;
  }

  /* ---------- badges ---------- */
  // drawn icons (so they look the same everywhere and never turn into emoji)
  const ICON_SVG = {
    "⑂": '<circle cx="6" cy="5.5" r="2.3"/><circle cx="18" cy="5.5" r="2.3"/><circle cx="12" cy="18.5" r="2.3"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 8v2c0 1.7 1.3 3 3 3h6c1.7 0 3-1.3 3-3V8M12 13v3"/>',
    "✦": '<path d="M12 2.5l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5z"/>',
    "☠": '<path fill-rule="evenodd" d="M12 3C7.7 3 4.6 6 4.6 10c0 2.4 1.1 4.1 2.7 5.2V19a1 1 0 0 0 1 1h1.2v-2h1.5v2h1.5v-2h1.5v2h1.2a1 1 0 0 0 1-1v-3.8c1.6-1.1 2.7-2.8 2.7-5.2C19.4 6 16.3 3 12 3zM9 9.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zm6 0a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z"/>',
    "★": '<path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.5l-5.9 3.3 1.3-6.7-4.9-4.6 6.6-.8z"/>',
    "꩜": '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M12 12.2a1.2 1.2 0 0 1 1.2-1.2 2.6 2.6 0 0 1 2.6 2.6 4.4 4.4 0 0 1-4.4 4.4 6.2 6.2 0 0 1-6.2-6.2 8 8 0 0 1 8-8 9.6 9.6 0 0 1 9.6 9.6"/>',
    "♪": '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9 17.5V5l10-2v12.5"/><circle cx="6.5" cy="17.5" r="2.7"/><circle cx="16.5" cy="15.5" r="2.7"/>',
    "⇄": '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M4 8h15m-4-4l4 4-4 4M20 16H5m4-4l-4 4 4 4"/>',
    "♥": '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
    "✔": '<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.5l5 5L19.5 7"/>',
    "✪": '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 6.4l1.7 3.6 3.9.5-2.9 2.7.8 3.9-3.5-2-3.5 2 .8-3.9-2.9-2.7 3.9-.5z"/>'
  };
  const icon = (g, size) => g === "⑂" ? `<span class="cm-glyph" style="font-size:${Math.round((size || 16) * 1.05)}px">⑂</span>` : `<svg viewBox="0 0 24 24" width="${size || 16}" height="${size || 16}" fill="currentColor" aria-hidden="true">${ICON_SVG[g] || ""}</svg>`;

  // every badge ladder: what is counted, the steps, and the "own everything" badge at the end
  const LADDERS = [
    { key: "cards", label: "Different cards", unit: "different cards", get: st => st.unique, total: st => st.uniqueTotal, desc: n => `${n} different cards collected`,
      steps: [[25, "Easily", "bronze", "⑂"], [250, "Hysteria", "silver", "⑂"], [1000, "Fury", "gold", "⑂"], [5000, "Invincible", "legend", "⑂"]],
      max: { title: "Assassin", glyph: "☠", desc: t => `Every card in the game (${t})` } },
    { key: "packs", label: "Packs opened", unit: "packs opened", get: st => st.opened, desc: n => `${n} packs opened`,
      steps: [[100, "Bliss", "bronze", "✦"], [1000, "Shine", "silver", "✦"], [5000, "Recess", "gold", "✦"], [15000, "Nishe", "legend", "☠"]] },
    { key: "legendary", label: "Legendary cards", unit: "Legendary cards", get: st => st.byRarity.legendary, total: st => st.totals.legendary, desc: n => `${n} Legendary cards`,
      steps: [[5, "Explorer", "gold", "★"], [50, "Glorious", "gold", "★"], [250, "Uprising", "legend", "★"], [500, "Aftermath", "legend", "★"]],
      max: { title: "Reaper", glyph: "☠", desc: t => `Every Legendary card (${t})` } },
    { key: "stickers", label: "Stickers", unit: "different stickers", get: st => st.byRarity.sticker, total: st => st.totals.sticker, desc: n => `${n} different stickers`,
      steps: [[25, "Euphoria", "bronze", "꩜"], [50, "Cryogen", "silver", "꩜"]],
      max: { title: "Overdue", glyph: "☠", desc: t => `Every sticker (${t})` } },
    { key: "lyrics", label: "Lyric cards", unit: "different lyric cards", get: st => st.byRarity.lyrics, total: st => st.totals.lyrics, desc: n => `${n} different lyric cards`,
      steps: [[5, "Hoodoo", "bronze", "♪"], [100, "Algorithm", "silver", "♪"], [250, "Blackout", "gold", "♪"]],
      max: { title: "Psycho", glyph: "☠", desc: t => `Every lyric card (${t})` } },
    { key: "trades", label: "Trades", unit: "trades", get: st => st.trades, desc: n => `${n} trades completed`,
      steps: [[1, "New Born", "bronze", "⇄"], [50, "Twin", "silver", "⇄"], [100, "Host", "gold", "⇄"], [500, "The Void", "legend", "☠"]] },
    { key: "gifts", label: "Gifts", unit: "cards gifted", get: st => st.gifts, desc: n => `${n} cards gifted`,
      steps: [[1, "Unravelling", "bronze", "♥"], [100, "Prague", "silver", "♥"], [500, "Starlight", "gold", "☠"]] }
  ];

  function badgesFor(st) {
    const b = [];
    for (const L of LADDERS) {
      const v = L.get(st);
      const hit = L.steps.filter(s => v >= s[0]).pop();
      if (hit) b.push({ glyph: hit[3], title: hit[1], desc: L.desc(v), tier: hit[2] });
      const t = L.total ? L.total(st) : 0;
      if (L.max && t > 0 && v >= t) b.push({ glyph: L.max.glyph, title: L.max.title, desc: L.max.desc(t), tier: "legend" });
    }
    for (const a of st.albums) {
      if (a.ultimateDone && PM.binderOn()) b.push({ glyph: "✦", title: a.pack.title + " Ultimate", desc: "Every card in every version and every frame", tier: "legend" });
      if (a.masterDone) b.push({ glyph: "✪", title: a.pack.title + " Master Set", desc: "Every card in every version", tier: "legend" });
      else if (a.complete) b.push({ glyph: "✔", title: a.pack.title + " Complete", desc: "Every card collected", tier: "gold" });
    }
    return b;
  }

  // how close someone is to the next badge in each ladder
  function progressFor(st) {
    const out = [];
    for (const L of LADDERS) {
      const v = L.get(st), t = L.total ? L.total(st) : 0;
      const reached = L.steps.filter(s => v >= s[0]);
      const cur = reached.length ? reached[reached.length - 1] : null;
      let next = L.steps.find(s => v < s[0]);
      let nextInfo = next ? { title: next[1], glyph: next[3], tier: next[2], target: next[0] } : null;
      const maxDone = L.max && t > 0 && v >= t;
      if (!nextInfo && L.max && !maxDone && t > 0) nextInfo = { title: L.max.title, glyph: L.max.glyph, tier: "legend", target: t };
      const curInfo = maxDone ? { title: L.max.title, glyph: L.max.glyph, tier: "legend" } : cur ? { title: cur[1], glyph: cur[3], tier: cur[2] } : null;
      const prevTarget = cur ? cur[0] : 0;
      const pct = nextInfo ? Math.max(0, Math.min(100, Math.floor((v - 0) / nextInfo.target * 100))) : 100;
      out.push({ total: t, key: L.key, label: L.label, unit: L.unit, value: v, current: curInfo, next: nextInfo, pct, done: !nextInfo, unreachable: !!(nextInfo && L.total && nextInfo.target > t && t > 0 && nextInfo.title !== (L.max && L.max.title)), prevTarget });
    }
    return out;
  }

  /* ---------- small pieces ---------- */
  // a clickable card picture; opens the card viewer
  function cardTile(packId, key, opts = {}) {
    const p = packById(packId); if (!p) return "";
    const { rel } = split(key);
    const r = PM.rarityOf(rel), frame = PM.frameIn(key) || opts.framed || "";
    return `<button type="button" class="coll r-${esc(r)}${PM.frameCls(frame)}${opts.cls ? " " + opts.cls : ""}" ${frame ? `data-framed="${esc(frame)}" ` : ""}data-pack="${esc(packId)}" data-rel="${esc(rel)}" title="${esc(PM.cardName(rel, p))}" aria-label="${esc(PM.cardName(rel, p))}"${opts.wanter ? ` data-wu="${esc(opts.wanter.u)}" data-wn="${esc(opts.wanter.n)}"${opts.wanter.m ? ` data-wm="${esc(JSON.stringify(opts.wanter.m))}"` : ""}` : ""}${opts.trader ? ` data-tu="${esc(opts.trader.u)}" data-tn="${esc(opts.trader.n)}" data-tk="${esc(opts.trader.key)}"` : ""}>
      <img loading="lazy" alt="" src="${esc(PM.fileUrl(p, rel))}">${opts.badge ? `<span class="coll-badge">${esc(opts.badge)}</span>` : ""}</button>`;
  }
  // make wide / square pictures keep their shape, and clicking open the viewer
  function wire(root) {
    root.querySelectorAll(".coll[data-pack]").forEach(btn => {
      if (btn.dataset.wired) return; btn.dataset.wired = "1";
      const img = btn.querySelector("img");
      const check = () => { if (img.naturalWidth > img.naturalHeight * 1.05) btn.classList.add("wide"); else if (Math.abs(img.naturalWidth - img.naturalHeight) <= img.naturalHeight * 0.05) btn.classList.add("sq"); };
      if (img.complete) check(); else img.addEventListener("load", check);
      btn.addEventListener("click", () => { const p = packById(btn.dataset.pack); if (p && btn.dataset.framed) PM.preferFramed(p, btn.dataset.rel, btn.dataset.framed); if (p) PM.viewCard(p, btn.dataset.rel, PM.navFrom(btn, packById)); });
    });
    PM.paintHearts(root);
  }
  const cardLabel = (packId, key) => { const p = packById(packId); return p ? PM.cardName(split(key).rel, p) : "a card"; };
  const packLabel = packId => { const p = packById(packId); return p ? p.title : packId; };

  function errorHTML(e) {
    if (/haven't been set up/i.test(e.message)) return `<p class="cm-msg">The community isn't switched on yet. Check back soon!</p>`;
    return `<p class="cm-msg">${esc(e.message || "Couldn't load this.")}</p>`;
  }

  return { esc, loadPacks, packById, realPacks, api, split, timeAgo, avatar, statsFor, badgesFor, progressFor, icon, cardTile, wire, cardLabel, packLabel, errorHTML, copies, ownedVersion };
})();

/* shows member avatar frames */
if (!window.__museFrames && !document.querySelector('script[src*="frames.js"]')) { const fs = document.createElement("script"); fs.src = "/frames.js?v=2"; document.head.appendChild(fs); }
