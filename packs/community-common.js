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

  function avatar(url, name, cls) {
    const initial = esc(((name || "M").trim().charAt(0) || "M").toUpperCase());
    if (url && /^https?:\/\//i.test(url)) return `<span class="cm-avatar ${cls || ""}"><img src="${esc(url)}" alt="" onerror="this.parentNode.textContent='${initial}'"></span>`;
    return `<span class="cm-avatar ${cls || ""}">${initial}</span>`;
  }

  /* ---------- counting someone's collection (counts = { packId: { cardKey: n } }) ---------- */
  function ownedVersion(pc, rel, back, i) {
    let n = pc[PM.keyOf(rel, back)] || 0;
    if (i === 0 && back) n += pc[rel] || 0;   // cards collected before backs were tracked
    return n;
  }
  const copies = (pc, rel, p) => PM.versionsOf(p, rel).reduce((n, b, i) => n + ownedVersion(pc, rel, b, i), 0);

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
        const vs = PM.versionsOf(p, rel);
        let any = false;
        vs.forEach((b, i) => { const n = ownedVersion(pc, rel, b, i); mTotal++; if (n > 0) { mOwned++; any = true; out.cards += n; } });
        if (any) { owned++; const r = PM.rarityOf(rel); if (out.byRarity[r] !== undefined) out.byRarity[r]++; }
      }
      out.unique += owned; out.uniqueTotal += cards.length;
      out.master += mOwned; out.masterTotal += mTotal;
      out.albums.push({ pack: p, owned, total: cards.length, mOwned, mTotal, complete: cards.length > 0 && owned === cards.length, masterDone: mTotal > 0 && mOwned === mTotal, opened: pc["~opened"] || 0 });
    }
    return out;
  }

  /* ---------- badges ---------- */
  const TIERS = (n, steps) => steps.filter(s => n >= s[0]).pop();
  function badgesFor(st) {
    const b = [];
    const t1 = TIERS(st.unique, [[25, "Easily", "bronze"], [250, "Hysteria", "silver"], [1000, "Fury", "gold"], [5000, "Invincible", "legend"]]);
    if (t1) b.push({ glyph: "⑂", title: t1[1], desc: `${st.unique} different cards collected`, tier: t1[2] });
    if (st.uniqueTotal > 0 && st.unique >= st.uniqueTotal) b.push({ glyph: "☠", title: "Assassin", desc: `Every card in the game (${st.uniqueTotal})`, tier: "legend" });

    const t2 = TIERS(st.opened, [[100, "Bliss", "bronze"], [1000, "Shine", "silver"], [5000, "Recess", "gold"], [15000, "Nishe", "legend"]]);
    if (t2) b.push({ glyph: t2[1] === "Nishe" ? "☠" : "✦", title: t2[1], desc: `${st.opened} packs opened`, tier: t2[2] });

    const t3 = TIERS(st.byRarity.legendary, [[5, "Explorer", "gold"], [50, "Glorious", "gold"], [250, "Uprising", "legend"], [500, "Aftermath", "legend"]]);
    if (t3) b.push({ glyph: "★", title: t3[1], desc: `${st.byRarity.legendary} Legendary cards`, tier: t3[2] });
    if (st.totals.legendary > 0 && st.byRarity.legendary >= st.totals.legendary) b.push({ glyph: "☠", title: "Reaper", desc: `Every Legendary card (${st.totals.legendary})`, tier: "legend" });

    const t4 = TIERS(st.byRarity.sticker, [[25, "Euphoria", "bronze"], [50, "Cryogen", "silver"]]);
    if (t4) b.push({ glyph: "꩜", title: t4[1], desc: `${st.byRarity.sticker} different stickers`, tier: t4[2] });
    if (st.totals.sticker > 0 && st.byRarity.sticker >= st.totals.sticker) b.push({ glyph: "☠", title: "Overdue", desc: `Every sticker (${st.totals.sticker})`, tier: "legend" });

    const t5 = TIERS(st.byRarity.lyrics, [[5, "Hoodoo", "bronze"], [100, "Algorithm", "silver"], [250, "Blackout", "gold"]]);
    if (t5) b.push({ glyph: "♪", title: t5[1], desc: `${st.byRarity.lyrics} different lyric cards`, tier: t5[2] });
    if (st.totals.lyrics > 0 && st.byRarity.lyrics >= st.totals.lyrics) b.push({ glyph: "☠", title: "Psycho", desc: `Every lyric card (${st.totals.lyrics})`, tier: "legend" });

    const t6 = TIERS(st.trades, [[1, "New Born", "bronze"], [50, "Twin", "silver"], [100, "Host", "gold"], [500, "The Void", "legend"]]);
    if (t6) b.push({ glyph: t6[1] === "The Void" ? "☠" : "⇄", title: t6[1], desc: `${st.trades} trades completed`, tier: t6[2] });
    const t7 = TIERS(st.gifts, [[1, "Unravelling", "bronze"], [100, "Prague", "silver"], [500, "Starlight", "gold"]]);
    if (t7) b.push({ glyph: t7[1] === "Starlight" ? "☠" : "♥", title: t7[1], desc: `${st.gifts} cards gifted`, tier: t7[2] });

    for (const a of st.albums) {
      if (a.masterDone) b.push({ glyph: "✪", title: a.pack.title + " Master Set", desc: "Every card in every version", tier: "legend" });
      else if (a.complete) b.push({ glyph: "✔", title: a.pack.title + " Complete", desc: "Every card collected", tier: "gold" });
    }
    return b;
  }

  /* ---------- small pieces ---------- */
  // a clickable card picture; opens the card viewer
  function cardTile(packId, key, opts = {}) {
    const p = packById(packId); if (!p) return "";
    const { rel } = split(key);
    const r = PM.rarityOf(rel);
    return `<button type="button" class="coll r-${esc(r)}${opts.cls ? " " + opts.cls : ""}" data-pack="${esc(packId)}" data-rel="${esc(rel)}" title="${esc(PM.cardName(rel, p))}" aria-label="${esc(PM.cardName(rel, p))}">
      <img loading="lazy" alt="" src="${esc(PM.fileUrl(p, rel))}">${opts.badge ? `<span class="coll-badge">${esc(opts.badge)}</span>` : ""}</button>`;
  }
  // make wide / square pictures keep their shape, and clicking open the viewer
  function wire(root) {
    root.querySelectorAll(".coll[data-pack]").forEach(btn => {
      if (btn.dataset.wired) return; btn.dataset.wired = "1";
      const img = btn.querySelector("img");
      const check = () => { if (img.naturalWidth > img.naturalHeight * 1.05) btn.classList.add("wide"); else if (Math.abs(img.naturalWidth - img.naturalHeight) <= img.naturalHeight * 0.05) btn.classList.add("sq"); };
      if (img.complete) check(); else img.addEventListener("load", check);
      btn.addEventListener("click", () => { const p = packById(btn.dataset.pack); if (p) PM.viewCard(p, btn.dataset.rel, PM.navFrom(btn, packById)); });
    });
    PM.paintHearts(root);
  }
  const cardLabel = (packId, key) => { const p = packById(packId); return p ? PM.cardName(split(key).rel, p) : "a card"; };
  const packLabel = packId => { const p = packById(packId); return p ? p.title : packId; };

  function errorHTML(e) {
    if (/haven't been set up/i.test(e.message)) return `<p class="cm-msg">The community isn't switched on yet. Check back soon!</p>`;
    return `<p class="cm-msg">${esc(e.message || "Couldn't load this.")}</p>`;
  }

  return { esc, loadPacks, packById, realPacks, api, split, timeAgo, avatar, statsFor, badgesFor, cardTile, wire, cardLabel, packLabel, errorHTML, copies, ownedVersion };
})();
