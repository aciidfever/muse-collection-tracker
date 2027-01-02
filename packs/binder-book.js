/* The real card binder on /packs/binder.html (computers only). Needs packs-common.js (PM). Looks are in binder-book.css.
   - Every kind of card starts on a fresh page. Two pages show at once; only those are in the page, so pictures load as you reach them.
   - In albums with their own frames, each card is followed by an empty pocket for every framed version, filled once you have it.
   - Close it to see the front cover, which can be recoloured and decorated with stickers earned in that album.
   - Book.open(null, packs) shows the Favorites binder, where cards can be dragged to any pocket. */
const Book = (() => {
  const $ = id => document.getElementById(id);
  const KINDS = [["common", "Common", "#c9ccd2"], ["rare", "Rare", "#6aa9ee"], ["legendary", "Legendary", "#f5c542"], ["sticker", "Stickers", "#b57bff"], ["lyrics", "Lyrics", "#4cc3ff"]];
  // the "album colour" cover of each album
  const COLORS = { "Origin of Muse": "#a52d51", "Showbiz": "#43aad7", "Origin of Symmetry": "#f38d05", "Hullabaloo": "#2f8755", "Absolution": "#3e5976", "Black Holes and Revelations": "#9b1d07", "The Resistance": "#f2ad10", "The 2nd Law": "#536da8", "Drones": "#505245", "Simulation Theory": "#e236c3", "The One": "#915ab1", "Will of the People": "#d54210", "The Wow! Signal": "#2c0209", "Dom Howard": "#3d2e45", "Matt Bellamy": "#4f7498", "Chris Wolstenholme": "#052872", "Belldom": "#6e6e6e", "Muse with Animals": "#edfef7", "Matt Being Sexual w Gear": "#b2b4b4" };
  const colorOf = id => COLORS[id] || "#4a4a55";
  // white writing on dark colours, black on light ones
  const inkOn = hex => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .04 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b > .3 ? "#000" : "#fff"; };
  const PER_SHEET = 9, FAV_SHEETS = 60, MAX_STICKERS = 40;

  const at = {};                     // which spread each binder was left open on
  let packs = [], pack = null, id = "", pages = [], marks = [], items = [], busy = false, closed = false, drawer = "";
  const el = (cls, html, tag = "div") => { const d = document.createElement(tag); d.className = cls; if (html) d.innerHTML = html; return d; };
  const last = () => Math.ceil(pages.length / 2) - 1;
  const packOf = pid => packs.find(p => p.id === pid);
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const artOf = p => { const c = p && (p.cover || (p.backs && p.backs[0])); return c ? PM.fileUrl(p, c) : ""; };
  const say = text => { const m = $("bookMsg"); if (m) { m.textContent = text || ""; m.className = text ? "bad" : ""; } };

  /* ---------- one card in a pocket ---------- */
  const baseCount = (p, rel) => PM.versionsOf(p, rel).reduce((n, b, i) => n + (PM.isFrame(b) ? 0 : PM.versionCount(p, rel, i)), 0);
  const heldKeys = (p, rel, ids) => { const v = PM.versionsOf(p, rel); return ids.map(f => [f, v.indexOf(f)]).filter(([, i]) => i >= 0 && PM.versionCount(p, rel, i) > 0); };
  const shapes = new Map();
  function card(p, rel, o) {
    const b = el(`coll r-${PM.rarityOf(rel)}${o.n ? "" : " missing"}${PM.frameCls(o.frame)}`, `<img loading="lazy" alt="" src="${PM.esc(PM.fileUrl(p, rel))}">${o.n > 1 ? `<span class="coll-badge">x${o.n}</span>` : ""}${o.star ? '<span class="coll-star" aria-hidden="true">&#9733;</span>' : ""}`, "button");
    b.type = "button"; b.dataset.pack = p.id; b.dataset.rel = rel; b.dataset.key = o.key || rel;
    b.setAttribute("aria-label", PM.cardName(rel, p) + (o.frame ? `, ${PM.frameName(o.frame)} frame` : ""));
    const img = b.firstChild;
    // which way round the picture is gets remembered, so a card never has to turn after you've reached its page
    const src = img.getAttribute("src"), fit = () => { const s = shapes.get(src); if (s) b.classList.add(s); };
    const check = () => { shapes.set(src, img.naturalWidth > img.naturalHeight * 1.05 ? "wide" : Math.abs(img.naturalWidth - img.naturalHeight) <= img.naturalHeight * .05 ? "sq" : ""); fit(); b.classList.remove("still"); };
    if (shapes.has(src)) fit(); else { b.classList.add("still"); img.addEventListener("load", check); img.addEventListener("error", () => b.classList.remove("still")); }
    return b;
  }
  // a favorite, in the exact version that was picked
  function tile(list, packId, key) {
    const p = list.find(x => x.id === packId);
    if (!p) return null;
    const [rel, back] = key.split("||"), i = PM.versionsOf(p, rel).indexOf(back || null), n = i < 0 ? 0 : PM.versionCount(p, rel, i);
    return card(p, rel, { n, frame: PM.isFrame(back) ? back : "", key });
  }
  // opens the card window on that exact version, with the arrows stepping through the rest of the list
  function view(list, favs, f) {
    const all = favs.map(x => ({ p: list.find(q => q.id === x.pack), rel: x.key.split("||")[0], key: x.key })).filter(x => x.p);
    const i = all.findIndex(x => x.key === f.key && x.p.id === f.pack);
    if (i >= 0) PM.viewCard(all[i].p, all[i].rel, { items: all, i });
  }

  /* ---------- making the pages ---------- */
  function sheet(pockets, big, label) {
    const s = el("sheet"), g = el("pockets" + (big ? " sixteen" : ""));
    g.append(...pockets);
    s.append(g, el("sheet-foot", `<span>${label}</span><span>${pages.length}</span>`));
    pages.push(s);
  }
  const pocketOf = child => { const q = el("pocket"); if (child) q.append(child); return q; };
  const add = (p, rel, b) => { const i = items.length; items.push({ p, rel, key: b.dataset.key }); b.addEventListener("click", () => { if (!busy) PM.viewCard(p, rel, { items, i }); }); return b; };

  const bar = (label, n, of) => `<div><span>${label}<span style="margin:0"><b>${n}</b>&nbsp;/ ${of}</span></span><div class="meter"><i style="width:${of ? n / of * 100 : 0}%"></i></div></div>`;
  function albumPages(p) {
    const have = PM.ownedCount(p), all = PM.totalCards(p), art = artOf(p), frames = PM.albumFrames(p);
    const first = el("sheet title", `${art ? '<div class="title-art"></div>' : ""}<h2>${PM.esc(p.title)}</h2><div class="meters">${bar("Collected", have, all)}${bar("Master set", PM.masterOwned(p), PM.masterTotal(p))}${frames.length ? bar("Ultimate", PM.ultimateOwned(p), PM.ultimateTotal(p)) : ""}</div>`);
    if (art) first.querySelector(".title-art").style.backgroundImage = `url("${art}")`;
    pages = [first]; marks = []; items = [];
    const starred = (rel, keys) => keys.some(k => PM.isFav(p.id, k));
    for (const [kind, label, color] of KINDS) {
      const rels = p.cards[kind] || [];
      if (!rels.length) continue;
      const framed = frames.length && PM.framable(rels[0]), big = framed && (1 + frames.length) % 3 !== 0;   // 3 pockets across fit 1 + 2, otherwise 4 across
      const pockets = [];
      for (const rel of rels) {
        const base = PM.baseVersionsOf(p, rel), own = base.find((b, i) => PM.versionCount(p, rel, i) > 0), k = PM.keyOf(rel, own === undefined ? base[0] : own);
        pockets.push(pocketOf(add(p, rel, card(p, rel, { n: baseCount(p, rel), key: k, star: starred(rel, base.map(b => PM.keyOf(rel, b))) }))));
        if (!framed) continue;
        for (const f of frames) {
          const ids = PM.frameBacks(p, f), got = heldKeys(p, rel, ids);
          if (!got.length) { const q = pocketOf(el("spot", PM.esc(PM.frameName(f)) + " Frame")); q.title = `Space for ${PM.cardName(rel, p)} in the ${PM.frameName(f)} frame`; pockets.push(q); continue; }
          const n = got.reduce((t, [, i]) => t + PM.versionCount(p, rel, i), 0);
          pockets.push(pocketOf(add(p, rel, card(p, rel, { n, frame: f, key: PM.keyOf(rel, got[0][0]), star: starred(rel, got.map(([x]) => PM.keyOf(rel, x))) }))));
        }
      }
      marks.push({ label, color, page: pages.length });
      const per = big ? 16 : PER_SHEET;
      for (let i = 0; i < pockets.length; i += per) { const part = pockets.slice(i, i + per); while (part.length < per) part.push(pocketOf()); sheet(part, big, label); }
    }
    // Christmas cards aren't part of any album's frames, so the ones you have get their own pages at the back
    const xmas = ["common", "rare", "legendary"].flatMap(r => p.cards[r] || []).map(rel => [rel, heldKeys(p, rel, ["frame:candy"])[0]]).filter(x => x[1]);
    if (xmas.length) {
      marks.push({ label: "Christmas", color: "#5fd08a", page: pages.length });
      const pockets = xmas.map(([rel, [f, i]]) => pocketOf(add(p, rel, card(p, rel, { n: PM.versionCount(p, rel, i), frame: f, key: PM.keyOf(rel, f), star: PM.isFav(p.id, PM.keyOf(rel, f)) }))));
      for (let i = 0; i < pockets.length; i += PER_SHEET) { const part = pockets.slice(i, i + PER_SHEET); while (part.length < PER_SHEET) part.push(pocketOf()); sheet(part, false, "Christmas 2026"); }
    }
    if (pages.length % 2) sheet(Array.from({ length: PER_SHEET }, () => pocketOf()), false, "");
  }

  function favoritePages() {
    const favs = PM.favorites();
    const first = el("sheet title", `<div class="title-star">&#9733;</div><h2>Favorites</h2>` + (!PM.isSignedIn() ? "<p>Sign in to start your Favorites binder.</p>"
      : favs.length ? `<p><b>${favs.length}</b> ${favs.length === 1 ? "card" : "cards"}<br>Drag a card to move it to any pocket.<br>Cards in here are locked, so they can't be traded away and nobody can ask for them.</p>`
      : "<p>Nothing in here yet.<br>Open any card you own and click <b>Add to favorites</b>.<br>Favorites are locked, so they can't be traded away and nobody can ask for them.</p>"));
    pages = [first]; marks = []; items = [];
    const bySlot = new Map(favs.map(f => [f.slot, f])), top = favs.length ? Math.max(...favs.map(f => f.slot)) : 0;
    let n = Math.floor(top / PER_SHEET) + 2;                       // always an empty page to move things to
    if (n % 2 === 0) n++;
    n = Math.min(n, FAV_SHEETS - 1);
    for (let s = 0; s < n; s++) {
      sheet(Array.from({ length: PER_SHEET }, (_, k) => {
        const slot = s * PER_SHEET + k, f = bySlot.get(slot), t = f && tile(packs, f.pack, f.key);
        const q = pocketOf(t || null);
        q.dataset.slot = slot;
        if (t) { t.fav = f; items.push({ p: packOf(f.pack), rel: f.key.split("||")[0], key: f.key }); const i = items.length - 1; t.addEventListener("click", () => { if (!busy && !t.moved) PM.viewCard(items[i].p, items[i].rel, { items, i }); }); }
        return q;
      }), false, "Favorites");
    }
  }

  /* ---------- covers: two to start with, the rest are earned in each album ---------- */
  function coversFor() {
    const share = p => PM.ownedCount(p) / (PM.totalCards(p) || 1), pct = p => Math.floor(share(p) * 100);
    const master = p => PM.masterOwned(p) >= PM.masterTotal(p), ult = p => PM.albumFrames(p).length && PM.ultimateOwned(p) >= PM.ultimateTotal(p);
    const out = [{ id: "red", name: "Red", ok: true }, { id: "black", name: "Black", ok: true }];
    if (pack) {
      const p = pack;
      out.push({ id: "color", name: "Album color", ok: share(p) >= .25, how: `Collect 25% (${pct(p)}% so far)` }, { id: "white", name: "White", ok: share(p) >= .5, how: `Collect 50% (${pct(p)}% so far)` });
      if (artOf(p)) out.push({ id: "art", name: "Album art", ok: share(p) >= 1, how: "Collect every card" });
      out.push({ id: "gold", name: "Gold", ok: master(p), how: "Finish the master set" });
      if (PM.albumFrames(p).length) out.push({ id: "holo", name: "Holographic", ok: ult(p), how: "Finish the ultimate set" });
      return out;
    }
    // the Favorites binder can wear anything you've unlocked in any album
    const real = packs.filter(p => !p.virtual);
    out.push({ id: "white", name: "White", ok: real.some(p => share(p) >= .5), how: "Collect 50% of any album" });
    for (const p of real) if (share(p) >= .25) out.push({ id: "color:" + p.id, name: p.title, ok: true });
    for (const p of real) if (share(p) >= 1 && artOf(p)) out.push({ id: "art:" + p.id, name: p.title + " art", ok: true });
    out.push({ id: "gold", name: "Gold", ok: real.some(master), how: "Finish any master set" }, { id: "holo", name: "Holographic", ok: real.some(ult), how: "Finish any ultimate set" });
    return out;
  }
  const look = () => { const l = PM.lookOf(id); return { cover: l.cover || "red", stickers: (l.stickers || []).map(s => ({ ...s })) }; };
  function dress(node, cover) {
    const i = cover.indexOf(":"), kind = i < 0 ? cover : cover.slice(0, i), p = i < 0 ? pack : packOf(cover.slice(i + 1));
    node.dataset.c = kind;
    node.style.setProperty("--album", colorOf(p && p.id));
    node.style.setProperty("--album-ink", inkOn(colorOf(p && p.id)));
    node.style.setProperty("--art", p && artOf(p) ? `url("${artOf(p)}")` : "none");
    return { kind, p };
  }

  let waiting = null, timer = null;   // a look that still has to be saved
  function flush() { clearTimeout(timer); if (!waiting) return; const [who, l] = waiting; waiting = null; PM.saveLook(who, l).then(() => say(""), e => say(e.message)); }
  function save(l, soon) { waiting = [id, l]; clearTimeout(timer); timer = setTimeout(flush, soon ? 0 : 700); }
  addEventListener("pagehide", flush);

  /* ---------- the front cover and its stickers ---------- */
  // the sticker pictures have see-through space round them: find the part that is really there
  const trims = new Map();
  function trim(src) {
    if (!trims.has(src)) trims.set(src, new Promise(done => {
      const im = new Image();
      im.onerror = () => done({ x: 0, y: 0, w: 1, h: 1, ar: 1.4 });
      im.onload = () => {
        const W = 150, H = Math.round(W * im.naturalHeight / im.naturalWidth), c = document.createElement("canvas");
        c.width = W; c.height = H;
        const g = c.getContext("2d"); g.drawImage(im, 0, 0, W, H);
        let a, x0 = W, y0 = H, x1 = -1, y1 = -1;
        try { a = g.getImageData(0, 0, W, H).data; } catch (e) { return done({ x: 0, y: 0, w: 1, h: 1, ar: H / W }); }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[(y * W + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < 0) return done({ x: 0, y: 0, w: 1, h: 1, ar: H / W });
        done({ x: x0 / W, y: y0 / H, w: (x1 - x0 + 1) / W, h: (y1 - y0 + 1) / H, ar: H / W });
      };
      im.src = src;
    }));
    return trims.get(src);
  }
  let now = null, chosen = -1;       // the look being edited, and which sticker is selected

  function drawLid() {
    const out = $("book").querySelector(".lid-out"), { kind, p } = dress(out, now.cover);
    $("book").querySelectorAll(".board, .lid-in").forEach(b => dress(b, now.cover));
    out.replaceChildren();
    if (kind === "art" && p) { const a = el("lid-art"); a.style.backgroundImage = `url("${artOf(p)}")`; out.append(a); }
    else out.append(el("lid-name", PM.esc(pack ? pack.title : "Favorites")));
    if (!pack && kind !== "art") out.append(el("lid-star", "&#9733;"));
    now.stickers.forEach((s, i) => out.append(sticker(s, i)));
  }
  function place(node, s) { node.style.left = s.x + "%"; node.style.top = s.y + "%"; node.style.width = s.s + "%"; node.style.setProperty("--r", s.r + "deg"); }
  function sticker(s, i) {
    const p = packOf(s.pack), n = el("stk" + (i === chosen ? " sel" : ""), `<div class="pic"><img alt="${PM.esc(p ? PM.cardName(s.card, p) : "Sticker")}" draggable="false"></div><button type="button" class="off" aria-label="Take this sticker off">&times;</button><button type="button" class="turnit" aria-label="Drag to turn or resize">&#8635;</button>`);
    n.dataset.n = i;
    place(n, s);
    if (p) {
      const src = PM.fileUrl(p, s.card), pic = n.firstChild, img = pic.firstChild;
      trim(src).then(t => { pic.style.aspectRatio = `${t.w} / ${t.h * t.ar}`; img.style.width = 100 / t.w + "%"; img.style.left = -t.x / t.w * 100 + "%"; img.style.top = -t.y / t.h * 100 + "%"; img.src = src; });
    }
    return n;
  }
  function lidPointer(e) {
    if (!closed || busy || e.button) return;
    const out = e.currentTarget, n = e.target.closest(".stk");
    if (!n) { if (chosen >= 0) { chosen = -1; drawLid(); } return; }
    e.preventDefault();
    let i = +n.dataset.n, s = now.stickers[i];
    if (e.target.closest(".off")) { now.stickers.splice(i, 1); chosen = -1; drawLid(); drawDrawer(); save(now); return; }
    // the sticker you touch comes to the top
    if (i !== now.stickers.length - 1 || chosen !== i) { now.stickers.splice(i, 1); now.stickers.push(s); i = now.stickers.length - 1; chosen = i; const turning = e.target.closest(".turnit"); drawLid(); if (turning) return; }
    const node = [...out.querySelectorAll(".stk")].pop(), box = out.getBoundingClientRect();
    const turning = e.target.closest(".turnit"), from = { ...s }, sx = e.clientX, sy = e.clientY;
    const cx = box.left + s.x / 100 * box.width, cy = box.top + s.y / 100 * box.height;
    const a0 = Math.atan2(sy - cy, sx - cx), d0 = Math.hypot(sx - cx, sy - cy) || 1;
    const move = m => {
      if (turning) {
        s.r = Math.round(from.r + (Math.atan2(m.clientY - cy, m.clientX - cx) - a0) * 180 / Math.PI);
        while (s.r > 180) s.r -= 360; while (s.r < -180) s.r += 360;
        s.s = Math.min(90, Math.max(8, from.s * Math.hypot(m.clientX - cx, m.clientY - cy) / d0));
      } else {
        s.x = Math.min(100, Math.max(0, from.x + (m.clientX - sx) / box.width * 100));
        s.y = Math.min(100, Math.max(0, from.y + (m.clientY - sy) / box.height * 100));
      }
      place(node, s);
    };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); save(now); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }

  /* ---------- the drawer under the binder: stickers, or covers ---------- */
  function drawDrawer() {
    const d = $("bookDrawer");
    // if you've scrolled down to the box, its room stays when it goes, or the whole page would jump
    const keep = !drawer && !d.hidden && scrollY + innerHeight > document.documentElement.scrollHeight - d.offsetHeight;
    d.classList.toggle("gone", keep);
    d.hidden = !drawer && !keep;
    if (!drawer) return;
    if (drawer === "covers") {
      d.innerHTML = `<h3>${pack ? "Binder cover" : "Favorites cover"}</h3><p>${pack ? "Collect more of this album to unlock more covers. Each album has its own." : "Anything you unlock in an album can go on your Favorites binder."}</p><div class="covers"></div><p id="bookMsg"></p>`;
      d.querySelector(".covers").append(...coversFor().map(c => {
        const b = el(now.cover === c.id ? "on" : "", `<i class="cover"></i>${PM.esc(c.name)}${c.ok ? "" : `<small>&#128274; ${PM.esc(c.how)}</small>`}`, "button");
        b.type = "button"; b.disabled = !c.ok;
        dress(b.firstChild, c.id);
        b.addEventListener("click", () => { now.cover = c.id; drawLid(); drawDrawer(); save(now, true); });
        return b;
      }));
      return;
    }
    const from = pack ? [pack] : packs.filter(p => !p.virtual), mine = [];
    for (const p of from) for (const rel of p.cards.sticker || []) { const n = PM.countOf(p, rel); if (n) mine.push({ p, rel, left: n - now.stickers.filter(s => s.pack === p.id && s.card === rel).length }); }
    const none = pack && !(pack.cards.sticker || []).length ? "This album doesn't have any stickers yet." : `You haven't pulled any ${pack ? PM.esc(pack.title) + " " : ""}stickers yet. Open packs to find some!`;
    d.innerHTML = `<h3>Stickers</h3><p>${!PM.isSignedIn() ? "Sign in to decorate your binders." : mine.length ? "Click a sticker to put it on the cover, then drag it anywhere. Use the round handle to turn it or change its size." : none}</p><div class="stickers"></div><p id="bookMsg"></p>`;
    if (!PM.isSignedIn()) return;
    d.querySelector(".stickers").append(...mine.map(m => {
      const b = el("", `<img alt="${PM.esc(PM.cardName(m.rel, m.p))}" src="${PM.esc(PM.fileUrl(m.p, m.rel))}">${m.left > 1 ? `<small>x${m.left}</small>` : ""}`, "button");
      b.type = "button"; b.disabled = m.left < 1; b.title = PM.cardName(m.rel, m.p);
      b.addEventListener("click", () => {
        if (now.stickers.length >= MAX_STICKERS) return say(`That's the most stickers a cover can hold (${MAX_STICKERS}).`);
        const k = now.stickers.length;
        now.stickers.push({ pack: m.p.id, card: m.rel, x: 34 + k * 17 % 40, y: 42 + k * 23 % 36, s: 30, r: [-8, 6, -3, 10][k % 4] });
        chosen = k; drawLid(); drawDrawer(); save(now);
      });
      return b;
    }));
  }

  /* ---------- turning pages ---------- */
  const side = (n, which) => { const s = pages[n]; s.classList.remove("left", "right"); s.classList.add(which); return s; };
  const put = (half, n) => half.replaceChildren(side(n, half.classList.contains("l") ? "left" : "right"));

  function controls() {
    const b = $("book"), s = at[id], row = $("bookRow");
    row.querySelector("span").textContent = closed ? "" : s === 0 ? "Front of the binder" : `Pages ${s * 2}–${Math.min(s * 2 + 1, pages.length - 1)} of ${pages.length - 1}`;
    row.querySelector("span").style.display = closed ? "none" : "";
    row.querySelectorAll("[data-d]").forEach(x => { x.hidden = closed; x.disabled = +x.dataset.d < 0 ? s === 0 : s === last(); });
    b.querySelectorAll(".edge").forEach(x => { x.disabled = +x.dataset.d > 0 && s === last(); });   // the left edge of the first page closes the binder
    row.querySelector("[data-lid]").textContent = closed ? "Open binder" : "Close binder";
    row.querySelector("[data-drawer=stickers]").hidden = !closed;
    row.querySelectorAll("[data-drawer]").forEach(x => x.setAttribute("aria-expanded", String(drawer === x.dataset.drawer)));
    b.querySelector(".stack.l").style.setProperty("--n", Math.min(9, s * 1.5));
    b.querySelector(".stack.r").style.setProperty("--n", Math.min(9, (last() - s) * 1.5));
    const on = marks.filter(m => Math.floor(m.page / 2) <= s).pop() || marks[0];
    b.querySelectorAll(".divider").forEach((d, i) => d.classList.toggle("on", marks[i] === on));
  }

  // while a page turns, and until the mouse is moved again, cards hold still even if the mouse ends up on top of one
  function holdStill() { $("book").querySelector(".bk").classList.add("turning"); }
  addEventListener("pointermove", e => { const bk = document.querySelector(".bk.turning"); if (bk && !busy && (e.movementX || e.movementY)) bk.classList.remove("turning"); });
  // load the pictures of the pages either side, so they're ready before you turn to them
  function getReady() { const s = at[id]; for (let n = s * 2 - 2; n < s * 2 + 4; n++) if (pages[n]) pages[n].querySelectorAll("img").forEach(im => { im.loading = "eager"; }); }

  const EASE = "cubic-bezier(.45,.05,.3,1)";
  async function go(to) {
    const from = at[id];
    to = Math.max(0, Math.min(last(), to));
    if (busy || closed || to === from) return;
    const b = $("book"), L = b.querySelector(".half.l"), R = b.querySelector(".half.r"), fwd = to > from;
    at[id] = to;
    holdStill();
    controls(); getReady();
    if (calm()) { put(L, to * 2); put(R, to * 2 + 1); return; }
    busy = true;
    const leaf = el("leaf"), front = el("side front"), back = el("side back");
    // turning forwards lifts the right page; backwards lays the left page back down on the right
    front.append(side(fwd ? from * 2 + 1 : to * 2 + 1, "right"), el("shade"));
    back.append(side(fwd ? to * 2 : from * 2, "left"), el("shade"));
    leaf.append(front, back);
    if (fwd) put(R, to * 2 + 1); else put(L, to * 2);
    b.querySelector(".spread").append(leaf);
    const time = { duration: 850, easing: EASE, fill: "both" };
    leaf.querySelectorAll(".shade").forEach(x => x.animate([{ opacity: 0 }, { opacity: .45, offset: .5 }, { opacity: 0 }], time));
    const turn = [{ transform: "rotateY(0) skewY(0)" }, { transform: "rotateY(-90deg) skewY(-3deg)", offset: .5 }, { transform: "rotateY(-180deg) skewY(0)" }];
    try { await leaf.animate(fwd ? turn : turn.slice().reverse().map((k, i) => ({ ...k, offset: [0, .5, 1][i] })), time).finished; } catch (e) {}
    if (leaf.isConnected) { put(L, to * 2); put(R, to * 2 + 1); leaf.remove(); }
    busy = false;
  }

  async function setClosed(shut) {
    if (busy || shut === closed) return;
    const bk = $("book").querySelector(".bk"), lid = bk.querySelector(".lid"), inside = lid.querySelector(".lid-in > div");
    chosen = -1;
    holdStill();
    drawLid();
    const done = () => {
      bk.classList.remove("moving"); bk.classList.toggle("closed", shut);
      put(bk.querySelector(".half.l"), at[id] * 2);
    };
    // the buttons and the box underneath change straight away, not with a jump at the end
    closed = shut; drawer = shut ? "stickers" : "";
    controls(); drawDrawer();
    if (calm()) return done();
    busy = true;
    inside.replaceChildren(side(at[id] * 2, "left"));           // the left page swings round with the cover
    bk.classList.add("closed", "moving");
    const right = bk.querySelector(".half.r"); right.style.visibility = "visible";
    const time = { duration: 950, easing: EASE, fill: "both" }, way = a => shut ? a : a.reverse();
    const a = lid.animate(way([{ transform: "perspective(4200px) rotateY(-180deg)" }, { transform: "perspective(4200px) rotateY(0deg)" }]), time), c = bk.animate(way([{ transform: "translateX(0)" }, { transform: "translateX(-25%)" }]), time);
    try { await Promise.all([a.finished, c.finished]); } catch (e) {}
    right.style.visibility = "";
    done(); a.cancel(); c.cancel();
    busy = false;
  }

  /* ---------- dragging favorites to another pocket ---------- */
  function dragStart(e) {
    const t = e.target.closest(".pocket .coll");
    if (pack || !t || !t.fav || e.button || busy || closed) return;
    const sx = e.clientX, sy = e.clientY;
    let fly = null, over = null, edge = null;
    t.moved = false;
    const move = m => {
      if (!fly) {
        if (Math.hypot(m.clientX - sx, m.clientY - sy) < 7) return;
        fly = t.cloneNode(true); fly.classList.add("flying"); fly.style.width = t.offsetWidth + "px";
        document.body.append(fly); t.classList.add("lifted"); t.moved = true;
      }
      fly.style.left = m.clientX + "px"; fly.style.top = m.clientY + "px";
      const under = document.elementFromPoint(m.clientX, m.clientY), q = under && under.closest(".book .pocket[data-slot]");
      if (q !== over) { if (over) over.classList.remove("drop"); over = q; if (q) q.classList.add("drop"); }
      // hold a card over the edge of a page to turn it
      const box = $("book").getBoundingClientRect(), d = m.clientX < box.left + 45 ? -1 : m.clientX > box.right - 45 ? 1 : 0;
      if (d !== (edge && edge.d)) { clearInterval(edge && edge.t); edge = d ? { d, t: setInterval(() => go(at[id] + d), 950) } : null; if (d) go(at[id] + d); }
    };
    const up = async () => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      clearInterval(edge && edge.t);
      if (!fly) return;
      fly.remove(); t.classList.remove("lifted");
      if (over) over.classList.remove("drop");
      setTimeout(() => { t.moved = false; }, 0);
      const to = over ? +over.dataset.slot : t.fav.slot;
      if (to === t.fav.slot) return;
      const other = PM.favorites().find(f => f.slot === to), moves = [[t.fav.pack, t.fav.key, to]];
      if (other) moves.push([other.pack, other.key, t.fav.slot]);   // a full pocket swaps
      const saved = PM.arrangeFavs(moves);
      open(null, packs);
      try { await saved; } catch (err) { $("bookRow").querySelector("span").textContent = err.message; }
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }

  /* ---------- putting it together ---------- */
  function build() {
    const b = $("book");
    b.innerHTML = `<div class="bk"><div class="board l cover"></div><div class="board r cover"></div><div class="dividers"></div>
      <div class="spread"><div class="stack l"></div><div class="stack r"></div><div class="half l"></div><div class="half r"></div><div class="crease"></div>
        <button type="button" class="edge p" data-d="-1" aria-label="Previous page" tabindex="-1"></button><button type="button" class="edge n" data-d="1" aria-label="Next page" tabindex="-1"></button></div>
      <div class="lid"><div class="lid-in cover"><div></div></div><div class="lid-out cover"></div></div></div>`;
    b.querySelectorAll(".edge").forEach(x => x.addEventListener("click", () => { const d = +x.dataset.d; if (d < 0 && at[id] === 0) setClosed(true); else go(at[id] + d); }));
    b.querySelector(".lid-out").addEventListener("pointerdown", lidPointer);
    b.querySelector(".lid-out").addEventListener("dblclick", e => { if (!e.target.closest(".stk")) setClosed(false); });
    b.querySelector(".spread").addEventListener("pointerdown", dragStart);
    b.addEventListener("dragstart", e => e.preventDefault());
    if ($("bookRow")) return;
    const row = el("turn-row", `<button type="button" class="turn" data-d="-1">&#9664; Turn back</button><span></span><button type="button" class="turn" data-d="1">Turn page &#9654;</button>
      <button type="button" class="turn gap" data-lid></button><button type="button" class="turn" data-drawer="stickers">Stickers</button><button type="button" class="turn" data-drawer="covers">Change cover</button>`);
    row.id = "bookRow";
    const d = el("drawer"); d.id = "bookDrawer"; d.hidden = true;
    b.after(row, d);
    row.addEventListener("click", e => {
      const t = e.target.closest("button");
      if (!t) return;
      if (t.dataset.d) go(at[id] + +t.dataset.d);
      else if (t.dataset.drawer) { drawer = drawer === t.dataset.drawer ? "" : t.dataset.drawer; drawDrawer(); controls(); }
      else setClosed(!closed);
    });
  }

  // p = an album, or null for Favorites
  function open(p, list) {
    packs = list; pack = p;
    if (waiting && waiting[0] !== (p ? p.id : PM.FAV_BINDER)) flush();
    const next = p ? p.id : PM.FAV_BINDER, same = next === id && $("book").firstChild;
    id = next;
    if (!$("book").firstChild) build();
    $("bookRow").hidden = false;
    if (!same) { closed = false; drawer = ""; chosen = -1; }     // a binder is always open when you get to it
    busy = false;
    const b = $("book"), bk = b.querySelector(".bk");
    b.querySelectorAll(".leaf").forEach(x => x.remove());
    bk.classList.remove("moving"); bk.classList.toggle("closed", closed);
    bk.classList.toggle("arranging", !p);
    if (!same || !now || !waiting) now = look();
    if (p) albumPages(p); else favoritePages();
    at[id] = Math.min(at[id] || 0, last());
    b.querySelector(".dividers").replaceChildren(...marks.map(m => { const t = el("divider", m.label, "button"); t.type = "button"; t.style.setProperty("--c", m.color); t.addEventListener("click", () => go(Math.floor(m.page / 2))); return t; }));
    put(b.querySelector(".half.l"), at[id] * 2);
    put(b.querySelector(".half.r"), at[id] * 2 + 1);
    drawLid(); drawDrawer(); controls(); getReady();
    PM.paintHearts(b);
  }
  // the page got too small for the binder: put it away
  function leave() { flush(); $("book").replaceChildren(); if ($("bookRow")) { $("bookRow").remove(); $("bookDrawer").remove(); } id = ""; now = null; }

  // the arrow keys turn pages too, unless a card or a trade window is open
  document.addEventListener("keydown", e => {
    if (!id || !["ArrowLeft", "ArrowRight", "Delete", "Backspace"].includes(e.key) || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if ([...document.querySelectorAll(".cv, .tm")].some(m => !m.hidden && m.offsetWidth)) return;
    if (e.key === "Delete" || e.key === "Backspace") { if (closed && chosen >= 0) { now.stickers.splice(chosen, 1); chosen = -1; drawLid(); drawDrawer(); save(now); } return; }
    if (closed) { if (e.key === "ArrowRight") setClosed(false); return; }
    if (e.key === "ArrowLeft" && at[id] === 0) setClosed(true); else go(at[id] + (e.key === "ArrowRight" ? 1 : -1));
  });
  return { open, leave, tile, view, close: () => setClosed(true) };
})();
