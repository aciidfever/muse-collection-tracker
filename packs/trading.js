/* Gifting, trading and trade-ins for the Binder. Needs packs-common.js (PM) first. */
const PMTrade = (() => {
  const COST = { common: 20, rare: 20, legendary: 5 };
  const UP = { common: { to: "rare", cost: 30 }, rare: { to: "legendary", cost: 50 } };
  // a finished set (every version owned) trades up: 30 Common -> Rare, 50 Rare -> Legendary
  const tradeInPlan = (p, r) => {
    const full = ownsEverything(p, r), u = UP[r];
    if (full && u && (p.cards[u.to] || []).length && !ownsEverything(p, u.to)) return { cost: u.cost, to: u.to, up: true, full };
    return { cost: COST[r], to: r, up: false, full };
  };
  const RARITIES = ["common", "rare", "legendary"];
  // Frame Maker: this many extra copies of one card put the album's frame on that card (you need every version of the card first)
  const FRAME_MAKER_PUBLIC = true;   // false = only the site owner sees the Frame Maker (also change it in functions/api/card-trading.js)
  const FRAME_COST = { common: 25, rare: 15, legendary: 10 };
  const esc = PM.esc;
  let packs = [], getActive = () => 0, modal = null;

  const packById = id => packs.find(p => p.id === id);
  const split = key => { const [rel, back] = String(key).split("||"); return { rel, back: back || null }; };
  const keyOf = PM.keyOf;
  const rarityName = r => r.charAt(0).toUpperCase() + r.slice(1);

  /* ---------- talking to the server ---------- */
  async function api(method, body, query) {
    const t = await PM.token();
    if (!t) throw new Error("Please sign in first.");
    const r = await fetch("/api/card-trading" + (query || ""), {
      method,
      headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.success) throw new Error(d.error || "Something went wrong. Please try again.");
    return d;
  }

  /* ---------- what you own ---------- */
  // every version you hold more than one copy of
  function duplicates() {
    const out = [];
    for (const p of packs) {
      for (const rel of PM.allCards(p)) {
        PM.versionsOf(p, rel).forEach((back, i) => {
          const n = PM.versionCount(p, rel, i);
          if (PM.canGive(p, rel, back, n)) out.push({ packId: p.id, key: keyOf(rel, back), count: n });
        });
      }
    }
    return out;
  }
  const spareCount = (p, rarity) => (p.cards[rarity] || []).reduce((total, rel) =>
    total + PM.baseVersionsOf(p, rel).reduce((n, back, i) => PM.isFav(p.id, keyOf(rel, back)) ? n : n + Math.max(0, PM.versionCount(p, rel, i) - 1), 0), 0);
  const ownsEverything = (p, rarity) => (p.cards[rarity] || []).every(rel =>
    PM.baseVersionsOf(p, rel).every((back, i) => PM.versionCount(p, rel, i) > 0));

  /* ---------- the popup ---------- */
  function body() { return modal.querySelector(".tm-body"); }
  let pendingSeen = null;
  function flushSeen() {
    if (!pendingSeen) return;
    const p = pendingSeen; pendingSeen = null;
    markSeen(p.gifts, p.trades);
  }
  function close() {
    flushSeen();
    if (!modal) return;
    modal.hidden = true;
    if (!document.querySelector(".cv:not([hidden])")) document.body.style.overflow = "";
  }
  function open(html) {
    flushSeen();
    if (!modal) {
      modal = document.createElement("div");
      modal.className = "tm";
      modal.hidden = true;
      modal.innerHTML = `<div class="tm-panel" role="dialog" aria-modal="true"><button class="tm-x" type="button" aria-label="Close">&times;</button><div class="tm-body"></div></div>`;
      document.body.appendChild(modal);
      modal.addEventListener("click", e => { if (e.target === modal) close(); });
      modal.querySelector(".tm-x").addEventListener("click", close);
      document.addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) close(); });
    }
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    show(html);
  }
  // sideways and square cards keep their shape
  function shapeCards(root) {
    root.querySelectorAll(".tp-card > img:first-child").forEach(img => {
      const check = () => { if (img.naturalWidth > img.naturalHeight * 1.05) img.closest(".tp-card").classList.add("wide"); else if (Math.abs(img.naturalWidth - img.naturalHeight) <= img.naturalHeight * 0.05) img.closest(".tp-card").classList.add("sq"); };
      if (img.complete) check(); else img.addEventListener("load", check);
    });
  }
  function show(html) {
    const el = body();
    el.innerHTML = html;
    modal.scrollTop = 0;
    shapeCards(el);
    return el;
  }

  /* ---------- little pieces ---------- */
  function thumb(packId, key, opts = {}) {
    const p = packById(packId);
    if (!p) return `<span class="tp-card"></span>`;
    const { rel, back } = split(key);
    const frame = PM.frameIn(key);   // framed copies show their frame, the others show which back they have
    const multi = frame ? !!PM.frameBackNo(p, frame) : PM.versionsOf(p, rel).length > 1;
    return `<span class="tp-card r-${PM.rarityOf(rel)}${opts.big ? " big" : ""}${PM.frameCls(frame)}">
      <img alt="" src="${esc(PM.fileUrl(p, rel))}">
      ${opts.badge ? `<span class="tp-badge">${esc(opts.badge)}</span>` : ""}
      ${multi && back && !opts.noBack ? `<img class="tp-back" alt="" src="${esc(PM.fileUrl(p, back))}">` : ""}
    </span>`;
  }
  const cardLabel = (packId, key) => {
    const p = packById(packId);
    return p ? PM.cardName(split(key).rel, p) : "a card";
  };
  const labelBlock = (packId, key) => {
    const p = packById(packId);
    return `<div class="tp-label"><b>${esc(cardLabel(packId, key))}</b><small>${esc(p ? p.title : "")}</small>${PM.frameIn(key) ? `<small class="tp-frame">${esc(PM.frameName(PM.frameIn(key)))}</small>` : ""}</div>`;
  };
  const msgBox = (text, kind) => `<div class="tm-msg ${kind || ""}">${esc(text)}</div>`;
  const fmtTime = s => {
    const d = new Date(String(s).replace(" ", "T") + "Z");
    return isNaN(d) ? "" : d.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
  };
  const fmtAfter = s => fmtTime(new Date(new Date(String(s).replace(" ", "T") + "Z").getTime() + 864e5).toISOString().slice(0, 19).replace("T", " "));
  async function afterChange() { try { await PM.refresh(); } catch (e) {} refreshBadge(); }

  /* ---------- choose one of your duplicates ---------- */
  function choose(title, onPick, onBack, onlyPack) {
    const dups = duplicates().filter(d => !onlyPack || d.packId === onlyPack);
    let html = `<h2 class="tm-title">${esc(title)}</h2>`;
    if (!dups.length) {
      html += `<p class="tm-sub">${onlyPack ? "You don't have any spare copies in this album yet. Switch to another album in the Binder to gift cards from it." : "You don't have any spare copies yet."} Duplicates show up when you pull a card you already own. You always keep one of each card.</p>`;
    } else {
      html += `<p class="tm-sub">Only duplicates can be given away. Tap one.</p>`;
      for (const p of packs) {
        const mine = dups.filter(d => d.packId === p.id);
        if (!mine.length) continue;
        html += `<div class="tm-packname">${esc(p.title)}</div><div class="tp-grid">` +
          mine.map(d => `<button type="button" class="tp-pick" data-pack="${esc(d.packId)}" data-key="${esc(d.key)}" aria-label="${esc(cardLabel(d.packId, d.key))}">${thumb(d.packId, d.key, d.count ? { badge: "x" + d.count } : {})}</button>`).join("") +
          `</div>`;
      }
    }
    html += `<div class="tm-actions"><button type="button" class="tm-btn ghost" data-back>${onBack ? "Back" : "Cancel"}</button></div>`;
    const el = show(html);
    el.querySelectorAll(".tp-pick").forEach(b => b.addEventListener("click", () => onPick(b.dataset.pack, b.dataset.key)));
    el.querySelector("[data-back]").addEventListener("click", () => onBack ? onBack() : close());
  }

  /* ---------- trade in ---------- */
  function tradeInScreen(note) {
    const p = packs[getActive()];
    if (!p) return;
    const rows = RARITIES.filter(r => (p.cards[r] || []).length).map(r => {
      const have = spareCount(p, r), plan = tradeInPlan(p, r), cost = plan.cost, full = plan.full;
      const ok = have >= cost && (plan.up || !full);
      const pct = Math.min(100, Math.round(have / cost * 100));
      return `<div class="ti-row r-${r}">
        <div class="ti-head"><b>${rarityName(r)}</b><span>${cost} duplicates = 1 ${plan.to} you don't have</span></div>
        <div class="ti-bar"><i style="width:${pct}%"></i></div>
        <div class="ti-foot">
          <span>${have} / ${cost} duplicates${full ? " &middot; you own them all!" : ""}</span>
          <button type="button" class="tm-btn" data-r="${r}" ${ok ? "" : "disabled"}>Trade in</button>
        </div>
      </div>`;
    }).join("");
    const el = show(`<h2 class="tm-title">Trade in dupes</h2>
      <p class="tm-sub">Swap extra copies for a card you don't have yet.<br>You'll always keep one of every card${PM.binderOn() ? ", and your favorites are never used" : ""}.</p>
      ${note || ""}${rows}${frameRow(p)}
      <div class="tm-actions"><button type="button" class="tm-btn ghost" data-done>Close</button></div>`);
    el.querySelector("[data-done]").addEventListener("click", close);
    wireFrameRow(el, p);
    el.querySelectorAll("[data-r]").forEach(b => b.addEventListener("click", () => tradeInConfirm(p, b.dataset.r)));
  }

  function tradeInConfirm(p, rarity) {
    const plan = tradeInPlan(p, rarity);
    const el = show(`<h2 class="tm-title">Trade in ${plan.cost} ${rarity} duplicates?</h2>
      <p class="tm-sub">${plan.cost} spare ${rarity} cards from ${esc(p.title)} will be swapped for 1 ${plan.to} card you don't have yet. It's chosen at random.</p>
      <div class="tm-actions"><button type="button" class="tm-btn" data-go>Trade in</button><button type="button" class="tm-btn ghost" data-back>Back</button></div>`);
    el.querySelector("[data-back]").addEventListener("click", () => tradeInScreen());
    const go = el.querySelector("[data-go]");
    go.addEventListener("click", async () => {
      go.disabled = true; go.textContent = "Trading...";
      try {
        const d = await api("POST", { action: "tradein", pack: p.id, rarity });
        await afterChange();
        const { rel } = split(d.reward.card);
        const rp = packById(d.reward.pack);
        const e2 = show(`<h2 class="tm-title">You got a new card!</h2>
          <div class="tp-reveal">${thumb(d.reward.pack, d.reward.card, { big: true })}</div>
          <div class="tp-label center"><b>${esc(rp ? PM.cardName(rel, rp) : "New card")}</b><small>${esc(rarityName(d.reward.rarity || rarity))} &middot; ${esc(rp ? rp.title : "")}</small></div>
          <div class="tm-actions"><button type="button" class="tm-btn" data-again>Trade in more</button><button type="button" class="tm-btn ghost" data-done>Done</button></div>`);
        e2.querySelector("[data-again]").addEventListener("click", () => tradeInScreen());
        e2.querySelector("[data-done]").addEventListener("click", close);
      } catch (err) {
        tradeInScreen(msgBox(err.message, "bad"));
      }
    });
  }

  /* ---------- Frame Maker ---------- */
  // extra copies of one card, all its versions together (one of each version is always kept)
  const extrasOf = (p, rel) => PM.baseVersionsOf(p, rel).reduce((n, back, i) => PM.isFav(p.id, keyOf(rel, back)) ? n : n + Math.max(0, PM.versionCount(p, rel, i) - 1), 0);
  // how many of the card's versions you have
  const versionsHeld = (p, rel) => PM.baseVersionsOf(p, rel).filter((back, i) => PM.versionCount(p, rel, i) > 0).length;
  const ownFramed = (p, rel, frame) => {
    const i = PM.versionsOf(p, rel).indexOf(frame);
    return i >= 0 && PM.versionCount(p, rel, i) > 0;
  };
  const backsHeld = (p, rel, frame) => PM.frameBacks(p, frame).filter(f => ownFramed(p, rel, f)).length;   // how many backs you have this card framed with
  const FRAME_SHOW = 4;   // how many cards show before "Show all"

  function frameRow(p) {
    if (!FRAME_MAKER_PUBLIC && !PM.isOwner()) return "";
    const frames = PM.albumFrames(p);
    const rates = RARITIES.filter(r => (p.cards[r] || []).length)
      .map(r => `<span class="fr-rate r-${r}"><b>${FRAME_COST[r]}</b> ${rarityName(r)}</span>`).join("");
    const head = text => `<div class="ti-row fr-row"><div class="ti-head"><b>Frame Maker</b></div><p class="fr-sub">${text}</p>`;
    if (!frames.length) return head("This album doesn't have its own frame yet.") + `</div>`;

    const isReady = c => c.have >= c.cost && c.held >= c.of;
    const list = RARITIES.flatMap(r => (p.cards[r] || []).map(rel => ({ rel, r, have: extrasOf(p, rel), cost: FRAME_COST[r], held: versionsHeld(p, rel), of: PM.baseVersionsOf(p, rel).length })))
      .filter(c => c.have > 0)
      .sort((a, b) => (isReady(b) - isReady(a)) || Math.min(1, b.have / b.cost) - Math.min(1, a.have / a.cost) || b.cost - a.cost);
    const names = [...new Set(frames.map(f => PM.frameName(f)))].join(", ").replace(/, ([^,]*)$/, " or $1");
    const items = list.map((c, i) => {
      const ok = isReady(c), got = frames.reduce((n, f) => n + backsHeld(p, c.rel, f), 0), all = frames.reduce((n, f) => n + PM.frameBacks(p, f).length, 0);
      return `<div class="fr-item r-${c.r}${ok ? " ready" : ""}"${i >= FRAME_SHOW ? " hidden" : ""}>
        <span class="fr-pic">${thumb(p.id, c.rel)}</span>
        <div class="fr-info"><b>${esc(PM.cardName(c.rel, p))}</b>
          <div class="ti-bar"><i style="width:${Math.min(100, Math.round(c.have / c.cost * 100))}%"></i></div>
          <small>${c.have} / ${c.cost} extra copies${got ? ` &middot; framed${all > 1 ? ` ${got} / ${all}` : ""}` : ""}</small>
          ${c.held < c.of ? `<small class="fr-need">Get every version first (${c.held} / ${c.of})</small>` : ""}</div>
        <button type="button" class="tm-btn" data-frame="${esc(c.rel)}" ${ok ? "" : "disabled"}>Frame it</button>
      </div>`;
    }).join("");
    return head(`Use up extra copies of the same card to put the ${esc(names)} frame on it.${(p.backs || []).length > 1 ? " You need every version of the card first, and you'll keep one of each." : " You'll always keep one."}`) + `
      <div class="fr-rates">${rates}</div>
      ${items || `<p class="fr-sub">You don't have any extra copies in this album yet.</p>`}
      ${list.length > FRAME_SHOW ? `<button type="button" class="fr-more" data-more>Show all ${list.length} cards</button>` : ""}
    </div>`;
  }
  function wireFrameRow(el, p) {
    const more = el.querySelector("[data-more]");
    if (more) more.addEventListener("click", () => { el.querySelectorAll(".fr-item[hidden]").forEach(i => { i.hidden = false; }); more.remove(); });
    el.querySelectorAll("[data-frame]").forEach(b => b.addEventListener("click", () => frameConfirm(p, b.dataset.frame)));
  }

  function frameConfirm(p, rel, pick) {
    const frames = PM.albumFrames(p), frame = pick || frames[0];
    const r = PM.rarityOf(rel), cost = FRAME_COST[r];
    const backs = PM.frameBacks(p, frame).length, got = backsHeld(p, rel, frame);
    const which = backs < 2 ? (got ? "You already have this one framed. This will make another." : "")
      : got >= backs ? "You already have this one framed with every card back, so you'll get a random one."
      : got ? `You have this framed with ${got} of ${backs} card backs. You'll get one you don't have yet.`
      : `It comes with a random card back. There are ${backs} to collect.`;
    const el = show(`<h2 class="tm-title">Frame this card?</h2>
      <p class="tm-sub">${cost} extra copies of <b>${esc(PM.cardName(rel, p))}</b> will be used up to make 1 framed copy.<br>You'll still keep ${PM.baseVersionsOf(p, rel).length > 1 ? "one of every version" : "one"}.</p>
      ${frames.length > 1 ? `<div class="fr-pick">${frames.map(f => `<button type="button" class="tm-tab${f === frame ? " active" : ""}" data-f="${esc(f)}">${esc(PM.frameName(f))}</button>`).join("")}</div>` : ""}
      <div class="tp-reveal">${thumb(p.id, keyOf(rel, frame), { big: true, noBack: true })}</div>
      <div class="tp-label center"><b>${esc(PM.cardName(rel, p))}</b><small>${esc(p.title)}</small><small class="tp-frame">${esc(PM.frameName(frame))} frame</small></div>
      ${which ? `<p class="tm-sub fr-which">${esc(which)}</p>` : ""}
      <div class="tm-actions"><button type="button" class="tm-btn" data-go>Use ${cost} copies</button><button type="button" class="tm-btn ghost" data-back>Back</button></div>`);
    el.querySelectorAll("[data-f]").forEach(b => b.addEventListener("click", () => frameConfirm(p, rel, b.dataset.f)));
    el.querySelector("[data-back]").addEventListener("click", () => tradeInScreen());
    const go = el.querySelector("[data-go]");
    go.addEventListener("click", async () => {
      go.disabled = true; go.textContent = "Framing...";
      try {
        const d = await api("POST", { action: "frame", pack: p.id, card: rel, frame });
        await afterChange();
        const backNo = PM.frameBackNo(p, split(d.reward.card).back);
        const e2 = show(`<h2 class="tm-title">Your card is framed!</h2>
          <div class="tp-reveal fr-reveal">${thumb(d.reward.pack, d.reward.card, { big: true, noBack: true })}${backNo ? `<span class="tp-card"><img alt="Card back" src="${esc(PM.fileUrl(p, split(d.reward.card).back))}"></span>` : ""}</div>
          <div class="tp-label center"><b>${esc(PM.cardName(rel, p))}</b><small>${esc(p.title)}</small><small class="tp-frame">${esc(PM.frameName(frame))} frame${backNo ? ` &middot; Back ${backNo} of ${backs}` : ""}</small></div>
          <div class="tm-actions"><button type="button" class="tm-btn" data-again>Frame another</button><button type="button" class="tm-btn ghost" data-done>Done</button></div>`);
        e2.querySelector("[data-again]").addEventListener("click", () => tradeInScreen());
        e2.querySelector("[data-done]").addEventListener("click", close);
      } catch (err) {
        tradeInScreen(msgBox(err.message, "bad"));
      }
    });
  }

  /* ---------- gifts ---------- */
  // gifts come only from the album you're viewing in the Binder
  function giftPick() {
    const p = packs[getActive()];
    if (!p) return;
    choose("Gift a card", (packId, key) => giftForm(packId, key), null, p.id);
    const sub = body().querySelector(".tm-sub");
    if (sub && body().querySelector(".tp-pick")) sub.textContent = `Showing spare cards from ${p.title}. Tap one to gift it.`;
  }

  async function giftForm(packId, key, note, fromViewer, toUser) {
    show(`<p class="tm-sub">Loading...</p>`);
    let left = null, limit = 5, nextAt = null;
    try { const s = await api("GET"); left = s.giftsLeft; limit = s.giftLimit; nextAt = s.nextGiftAt; } catch (e) {}
    const none = left === 0;
    const el = show(`<h2 class="tm-title">Gift a card</h2>
      <div class="tp-reveal">${thumb(packId, key, { big: true })}</div>
      ${labelBlock(packId, key).replace('class="tp-label"', 'class="tp-label center"')}
      <p class="tm-sub">${left === null ? "" : none
        ? `You've used all ${limit} gifts for today. Your next one opens ${esc(fmtAfter(nextAt))}.`
        : `Gifts left today: <b>${left}</b> of ${limit}`}</p>
      ${note || ""}
      <label class="tm-field">Member's username<input type="text" id="gUser" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="username" value="${esc(toUser || "")}"></label>
      <div class="tm-actions"><button type="button" class="tm-btn" data-send ${none ? "disabled" : ""}>Send gift</button><button type="button" class="tm-btn ghost" data-back>Back</button></div>`);
    el.querySelector("[data-back]").addEventListener("click", () => fromViewer ? close() : giftPick());
    const send = el.querySelector("[data-send]"), input = el.querySelector("#gUser");
    const go = async () => {
      const to = input.value.trim();
      if (!to) { input.focus(); return; }
      send.disabled = true; send.textContent = "Sending...";
      try {
        const d = await api("POST", { action: "gift", pack: packId, card: key, to });
        await afterChange();
        const e2 = show(`<h2 class="tm-title">Gift sent!</h2>
          <div class="tp-reveal">${thumb(packId, key, { big: true })}</div>
          <p class="tm-sub">${esc(cardLabel(packId, key))} is on its way to <b>${esc(d.gifted.to)}</b>. Gifts left today: ${d.giftsLeft}.</p>
          <div class="tm-actions">${fromViewer ? "" : `<button type="button" class="tm-btn" data-more>Gift another</button>`}<button type="button" class="tm-btn ghost" data-done>Done</button></div>`);
        e2.querySelector("[data-more]")?.addEventListener("click", giftPick);
        e2.querySelector("[data-done]").addEventListener("click", close);
      } catch (err) {
        giftForm(packId, key, msgBox(err.message, "bad"), fromViewer, toUser);
      }
    };
    send.addEventListener("click", go);
    input.addEventListener("keydown", e => { if (e.key === "Enter") go(); });
  }

  // from the card viewer
  function gift(packObj, rel, back, toUser) {
    open("");
    giftForm(packObj.id, keyOf(rel, back), "", true, toUser);
  }

  /* ---------- offer a trade ---------- */
  // wantKey = the card you'd like from `username`
  function propose(packObj, rel, back, username, displayName) {
    const wantKey = keyOf(rel, back);
    open("");
    proposePick(packObj.id, wantKey, username, displayName);
  }

  async function proposePick(wantPack, wantKey, username, displayName) {
    const name = displayName || username;
    show(`<p class="tm-sub">Loading...</p>`);
    let owned;
    try { owned = (await api("GET", null, "?has=" + encodeURIComponent(username))).owned || {}; }
    catch (err) {
      show(`<h2 class="tm-title">Trade with ${esc(name)}</h2>${msgBox(err.message, "bad")}<div class="tm-actions"><button type="button" class="tm-btn ghost" data-done>Close</button></div>`)
        .querySelector("[data-done]").addEventListener("click", close);
      return;
    }
    // what they hold, by version (old saves without a back count as the first back)
    const theirs = id => {
      const p = packById(id), set = new Set();
      for (const k of owned[id] || []) {
        const { rel, back } = split(k);
        set.add(!back && p && p.backs && p.backs.length && PM.rarityOf(rel) !== "sticker" && PM.rarityOf(rel) !== "lyrics" ? keyOf(rel, p.backs[0]) : k);
      }
      return set;
    };
    const rarity = PM.rarityOf(split(wantKey).rel);
    const eligible = duplicates().filter(d => PM.rarityOf(split(d.key).rel) === rarity);
    const albums = [];
    for (const p of packs) {
      const their = theirs(p.id);
      const list = eligible.filter(d => d.packId === p.id && !their.has(d.key));
      if (list.length) albums.push({ p, list });
    }
    const want = `<div class="tp-want">They have a spare: ${thumb(wantPack, wantKey)}${labelBlock(wantPack, wantKey)}</div>`;
    if (!albums.length) {
      show(`<h2 class="tm-title">Trade with ${esc(name)}</h2>${want}
        <p class="tm-sub">You don't have a spare ${esc(rarity)} card that ${esc(name)} is missing, so there's nothing to offer yet.</p>
        <div class="tm-actions"><button type="button" class="tm-btn ghost" data-done>Cancel</button></div>`)
        .querySelector("[data-done]").addEventListener("click", close);
      return;
    }
    albumPickScreen({
      title: `Trade with ${esc(name)}`, want, sub: `Pick a spare ${esc(rarity)} card to give them. Only cards ${esc(name)} doesn't have yet are shown.`,
      albums, startPack: wantPack, onPick: (pk, key) => proposeConfirm(pk, key, wantPack, wantKey, username, displayName)
    });
  }

  // a tabbed, swipeable grid of cards grouped by album; calls onPick(packId, key) when one is tapped
  function albumPickScreen(o) {
    const { albums, title, want, sub, startPack, onPick } = o;
    let at = Math.max(0, albums.findIndex(a => a.p.id === startPack));
    const el = show(`<h2 class="tm-title">${title}</h2>${want}
      <p class="tm-sub">${sub}</p>
      <div class="tm-tabsrow">
        <button type="button" class="tm-arrow" data-d="-1" aria-label="Previous album">&#9664;</button>
        <div class="tm-tabs">${albums.map((x, n) => `<button type="button" class="tm-tab" data-i="${n}">${esc(x.p.title)}</button>`).join("")}</div>
        <button type="button" class="tm-arrow" data-d="1" aria-label="Next album">&#9654;</button>
      </div>
      <div class="tp-grid" id="tmAlbum"></div>
      <div class="tm-actions"><button type="button" class="tm-btn ghost" data-back>Cancel</button></div>`);
    const grid = el.querySelector("#tmAlbum");
    const tabs = el.querySelectorAll(".tm-tab"), arrows = el.querySelectorAll(".tm-arrow");
    const draw = (first) => {
      const a = albums[at];
      tabs.forEach((t, n) => {
        t.classList.toggle("active", n === at);
        if (n === at) PM.scrollTabTo(el.querySelector(".tm-tabs"), t, !first);
      });
      arrows[0].disabled = at === 0;
      arrows[1].disabled = at === albums.length - 1;
      grid.innerHTML = a.list.map(d => `<button type="button" class="tp-pick" data-pack="${esc(d.packId)}" data-key="${esc(d.key)}" aria-label="${esc(cardLabel(d.packId, d.key))}">${thumb(d.packId, d.key, d.count ? { badge: "x" + d.count } : {})}</button>`).join("");
      shapeCards(grid);
      grid.classList.remove("tm-fade"); void grid.offsetWidth; grid.classList.add("tm-fade");
    };
    tabs.forEach(b => b.addEventListener("click", () => { at = +b.dataset.i; draw(); }));
    arrows.forEach(b => b.addEventListener("click", () => { const n = at + +b.dataset.d; if (n >= 0 && n < albums.length) { at = n; draw(); } }));
    grid.addEventListener("click", e => { const b = e.target.closest(".tp-pick"); if (b) onPick(b.dataset.pack, b.dataset.key); });
    el.querySelector("[data-back]").addEventListener("click", close);
    let sx = null;
    grid.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
    grid.addEventListener("touchend", e => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx; sx = null;
      if (Math.abs(dx) > 70) { const n = at + (dx < 0 ? 1 : -1); if (n >= 0 && n < albums.length) { at = n; draw(); } }
    }, { passive: true });
    draw(true);
  }


  /* ---------- trade with someone who is looking for a card you have ---------- */
  // what they hold, by version (old saves without a back count as the first back)
  function theirKeys(owned, id) {
    const p = packById(id), set = new Set();
    for (const k of owned[id] || []) {
      const { rel, back } = split(k);
      set.add(!back && p && p.backs && p.backs.length && PM.rarityOf(rel) !== "sticker" && PM.rarityOf(rel) !== "lyrics" ? keyOf(rel, p.backs[0]) : k);
    }
    return set;
  }

  async function offerForWanted(packObj, rel, username, displayName) {
    const name = displayName || username;
    open("");
    show(`<p class="tm-sub">Loading...</p>`);
    const fail = text => show(`<h2 class="tm-title">Trade with ${esc(name)}</h2><p class="tm-sub">${text}</p><div class="tm-actions"><button type="button" class="tm-btn ghost" data-done>Close</button></div>`).querySelector("[data-done]").addEventListener("click", close);
    let d;
    try { d = await api("GET", null, "?has=" + encodeURIComponent(username)); }
    catch (err) { fail(esc(err.message)); return; }
    const owned = d.owned || {}, spares = d.spares || {};
    // the version of that card you can spare that they don't have yet
    const their = theirKeys(owned, packObj.id);
    let giveKey = null;
    PM.versionsOf(packObj, rel).forEach((back, i) => {
      const k = keyOf(rel, back);
      if (!giveKey && PM.canGive(packObj, rel, back, PM.versionCount(packObj, rel, i)) && !their.has(k)) giveKey = k;
    });
    if (!giveKey) { fail(`You don't have an extra copy of ${esc(cardLabel(packObj.id, rel))} in a version ${esc(name)} is missing.`); return; }
    const rarity = PM.rarityOf(rel);
    const albums = [];
    for (const p of packs) {
      const list = [];
      for (const k of theirKeys(spares, p.id)) {
        const { rel: r2, back } = split(k);
        if (PM.rarityOf(r2) !== rarity) continue;
        const idx = PM.versionsOf(p, r2).indexOf(back);
        if (PM.versionCount(p, r2, idx < 0 ? 0 : idx) > 0) continue;   // you already own that one
        list.push({ packId: p.id, key: k });
      }
      if (list.length) albums.push({ p, list });
    }
    const give = `<div class="tp-want">You give: ${thumb(packObj.id, giveKey)}${labelBlock(packObj.id, giveKey)}</div>`;
    if (!albums.length) { fail(`${esc(name)} doesn't have a spare ${esc(rarity)} card that you're missing, so there's nothing to ask for in return yet.`); return; }
    const again = () => offerForWanted(packObj, rel, username, displayName);
    albumPickScreen({
      title: `Trade with ${esc(name)}`, want: give,
      sub: `Pick a spare ${esc(rarity)} card from ${esc(name)} to get in return. Only cards you don't have yet are shown.`,
      albums, startPack: packObj.id,
      onPick: (pk, key) => proposeConfirm(packObj.id, giveKey, pk, key, username, displayName, "", again)
    });
  }

  function proposeConfirm(givePack, giveKey, wantPack, wantKey, username, displayName, note, backFn) {
    const el = show(`<h2 class="tm-title">Offer this trade?</h2>
      <div class="tr-cards">
        <div><div class="tr-lab">You give</div>${thumb(givePack, giveKey, { big: true })}${labelBlock(givePack, giveKey)}</div>
        <div class="tr-arrows">&#8644;</div>
        <div><div class="tr-lab">You get</div>${thumb(wantPack, wantKey, { big: true })}${labelBlock(wantPack, wantKey)}</div>
      </div>
      <p class="tm-sub">${esc(displayName || username)} will see your offer in their Trades list. Nothing moves unless they accept.</p>
      ${note || ""}
      <div class="tm-actions"><button type="button" class="tm-btn" data-go>Send offer</button><button type="button" class="tm-btn ghost" data-back>Back</button></div>`);
    el.querySelector("[data-back]").addEventListener("click", () => backFn ? backFn() : proposePick(wantPack, wantKey, username, displayName));
    const go = el.querySelector("[data-go]");
    go.addEventListener("click", async () => {
      go.disabled = true; go.textContent = "Sending...";
      try {
        const d = await api("POST", { action: "propose", to: username, givePack, giveCard: giveKey, wantPack, wantCard: wantKey });
        refreshBadge();
        const e2 = show(`<h2 class="tm-title">Offer sent!</h2><p class="tm-sub">We'll show it to <b>${esc(d.sentTo)}</b>. You can cancel it any time from your Trades list. Offers expire after 7 days.</p>
          <div class="tm-actions"><button type="button" class="tm-btn ghost" data-done>Done</button></div>`);
        e2.querySelector("[data-done]").addEventListener("click", close);
      } catch (err) {
        proposeConfirm(givePack, giveKey, wantPack, wantKey, username, displayName, msgBox(err.message, "bad"), backFn);
      }
    });
  }

  /* ---------- your trades and gifts ---------- */
  async function tradesScreen(note) {
    if (modal && !modal.hidden) show(`<p class="tm-sub">Loading...</p>`);
    let s;
    try { s = await api("GET"); } catch (err) { show(`<h2 class="tm-title">Trades</h2>${msgBox(err.message, "bad")}<div class="tm-actions"><button type="button" class="tm-btn ghost" data-done>Close</button></div>`).querySelector("[data-done]").addEventListener("click", close); return; }
    const who = (u, n) => `<a href="/user.html?username=${encodeURIComponent(u)}">${esc(n || u)}</a>`;

    const seenG = seenKey(), seenT = seenTrades();
    const newGifts = (s.received || []).filter(g => String(g.at) > seenG);
    const updates = (s.resolved || []).filter(t => !seenT.includes(t.id));
    const mini = (givePack, giveCard, wantPack, wantCard, l1, l2) => `<div class="tr-mini">
        <div><i>${l1}</i>${thumb(givePack, giveCard)}</div><span class="tr-arrows">&#8644;</span><div><i>${l2}</i>${thumb(wantPack, wantCard)}</div></div>`;
    const tip = (a, b) => esc(`${cardLabel(a.pack, a.card)} / ${cardLabel(b.pack, b.card)}`);
    const circle = (act, kind, sym, label) => `<button type="button" class="tr-circle ${kind}" data-act="${act}" aria-label="${label}" title="${label}">${sym}</button>`;

    const incoming = s.incoming.map(t => `<div class="tr-item tr-row" data-id="${t.id}" title="${tip({ pack: t.givePack, card: t.giveCard }, { pack: t.wantPack, card: t.wantCard })}">
      <div class="tr-name">${who(t.fromUsername, t.fromName)}</div>
      ${mini(t.givePack, t.giveCard, t.wantPack, t.wantCard, "get", "give")}
      <div class="tr-btns">${circle("decline", "no", "&#10005;", "Decline")}${circle("accept", "ok", "&#10003;", "Accept")}</div>
    </div>`).join("") || `<p class="tm-sub">No trades waiting for you.</p>`;

    const outgoing = s.outgoing.map(t => `<div class="tr-item tr-row" data-id="${t.id}" title="${tip({ pack: t.givePack, card: t.giveCard }, { pack: t.wantPack, card: t.wantCard })}">
      <div class="tr-name">${who(t.toUsername, t.toName)}</div>
      ${mini(t.givePack, t.giveCard, t.wantPack, t.wantCard, "give", "get")}
      <div class="tr-btns">${circle("cancel", "no", "&#10005;", "Cancel offer")}</div>
    </div>`).join("") || `<p class="tm-sub">No trades sent.</p>`;

    const upd = updates.map(t => `<div class="tr-item tr-row tr-upd ${t.status}">
      <div class="tr-name">${who(t.toUsername, t.toName)}<small>${t.status === "accepted" ? "accepted your trade" : "declined your trade"}</small></div>
      ${mini(t.givePack, t.giveCard, t.wantPack, t.wantCard, "gave", "got")}
      <div class="tr-btns"><span class="tr-circle static ${t.status === "accepted" ? "ok" : "no"}">${t.status === "accepted" ? "&#10003;" : "&#10005;"}</span></div>
    </div>`).join("");

    const received = newGifts.map(g => `<div class="tr-gift">${thumb(g.pack, g.card)}<div><div>${who(g.fromUsername, g.from)} gifted you</div>${labelBlock(g.pack, g.card)}<small>${esc(fmtTime(g.at))}</small></div></div>`).join("")
      || `<p class="tm-sub">No new gifts.</p>`;

    pendingSeen = { gifts: newGifts, trades: updates };
    const el = show(`<h2 class="tm-title">Trades &amp; gifts</h2>${note || ""}
      ${upd ? `<div class="tm-packname">Trade updates</div>${upd}` : ""}
      <div class="tm-packname">Trade offers</div>${incoming}
      <div class="tm-packname">Trades you sent</div>${outgoing}
      <div class="tm-packname">Gifts you received</div>${received}
      <div class="tm-actions"><button type="button" class="tm-btn ghost" data-done>Close</button></div>`);
    el.querySelector("[data-done]").addEventListener("click", close);
    el.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", async () => {
      const id = +b.closest(".tr-item").dataset.id;
      b.closest(".tr-item").querySelectorAll("button").forEach(x => x.disabled = true);
      try {
        await api("POST", { action: b.dataset.act, id });
        await afterChange();
        const text = b.dataset.act === "accept" ? "Trade complete! The new card is in your binder." : b.dataset.act === "decline" ? "Offer declined." : "Offer cancelled.";
        tradesScreen(msgBox(text, "good"));
      } catch (err) {
        await afterChange();
        tradesScreen(msgBox(err.message, "bad"));
      }
    }));
  }

  /* ---------- the buttons on the binder ---------- */
  let bar = null;
  function mount(el, opts) {
    packs = opts.packs; getActive = opts.getActive;
    bar = el;
    if (!PM.isSignedIn()) {
      el.innerHTML = `<p class="auth-note">Sign in to trade in duplicates, gift cards and trade with other members.</p>`;
      return;
    }
    el.innerHTML = `<div class="tb-row">
      <button type="button" class="tb-btn" data-open="tradein">Trade in</button>
      <button type="button" class="tb-btn" data-open="gift">Gift</button>
      <button type="button" class="tb-btn" data-open="trades">Trades<span class="tb-dot" hidden></span></button>
    </div>`;
    el.querySelector('[data-open="tradein"]').addEventListener("click", () => { open(""); tradeInScreen(); });
    el.querySelector('[data-open="gift"]').addEventListener("click", () => { open(""); giftPick(); });
    el.querySelector('[data-open="trades"]').addEventListener("click", () => { open(""); tradesScreen(); });
    refreshBadge();
    if (!pollTimer) pollTimer = setInterval(refreshBadge, 60000);
  }
  let pollTimer = null;
  function seenKey() { try { return localStorage.getItem("pmGiftSeen") || ""; } catch (e) { return ""; } }
  function seenTrades() { try { return JSON.parse(localStorage.getItem("pmTradesSeen") || "[]"); } catch (e) { return []; } }
  // remember what you've already been shown, so it is gone the next time you open Trades
  function markSeen(gifts, trades) {
    const latest = (gifts || []).reduce((m, g) => String(g.at) > m ? String(g.at) : m, "");
    try {
      if (latest && latest > seenKey()) localStorage.setItem("pmGiftSeen", latest);
      if (trades && trades.length) localStorage.setItem("pmTradesSeen", JSON.stringify(seenTrades().concat(trades.map(t => t.id)).slice(-200)));
    } catch (e) {}
    refreshBadge();
  }
  async function refreshBadge() {
    if (!bar || !PM.isSignedIn()) return;
    const dot = bar.querySelector(".tb-dot");
    if (!dot) return;
    try {
      const s = await api("GET");
      const sg = seenKey(), st = seenTrades();
      const n = s.incoming.length
        + (s.received || []).filter(g => String(g.at) > sg).length
        + (s.resolved || []).filter(t => !st.includes(t.id)).length;
      dot.hidden = !n;
      dot.textContent = n || "";
      if (PM.updateTabDot) PM.updateTabDot();
    } catch (e) {}
  }

  /* ---------- styles ---------- */
  const css = document.createElement("style");
  css.textContent = `
    .tb-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin: 0 auto 16px; }
    .tb-btn { position: relative; background: rgba(255,255,255,.08); color: #fff; border: 1px solid rgba(255,255,255,.6); border-radius: 999px; padding: 10px 20px; font: 700 .9rem "DM Sans", sans-serif; cursor: pointer; }
    .tb-btn:hover { background: #fff; border-color: #fff; color: #111; }
    .tb-dot { position: absolute; top: -6px; right: -6px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: #f5c542; color: #111; font: 800 .7rem "DM Sans", sans-serif; display: flex; align-items: center; justify-content: center; }
    .tb-dot[hidden] { display: none; }
    .tm-tabsrow { display: flex; align-items: center; gap: 8px; margin: 6px 0 12px; }
    .tm-tabs { flex: 1 1 auto; min-width: 0; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding: 2px; }
    .tm-tabs::-webkit-scrollbar { display: none; }
    .tm-tab { flex: 0 0 auto; background: #151515; color: var(--text-secondary); border: 1px solid var(--border-color); border-radius: 999px; padding: 8px 14px; font: 700 .8rem "DM Sans", sans-serif; cursor: pointer; white-space: nowrap; }
    .tm-tab.active { background: var(--red-primary); border-color: var(--red-primary); color: #fff; }
    .tm-arrow { display: none; flex: 0 0 auto; background: #151515; color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 999px; width: 36px; height: 36px; cursor: pointer; }
    .tm-arrow:disabled { opacity: .3; cursor: default; }
    @media (min-width: 900px) { .tm-arrow { display: block; } }

    .tm { position: fixed; inset: 0; z-index: 3000; background: rgba(0,0,0,.86); overflow-y: auto; display: flex; padding: 16px 12px; font-family: "DM Sans", sans-serif; color: var(--text-primary); }
    .tm[hidden] { display: none; }
    .tm-panel { position: relative; margin: auto; width: 100%; max-width: 560px; background: #111; border: 1px solid var(--border-color); border-radius: 16px; padding: 34px 18px 22px; }
    .tm-x { position: absolute; top: 6px; right: 12px; background: none; border: none; color: var(--text-secondary); font-size: 2rem; line-height: 1; cursor: pointer; padding: 6px 10px; }
    .tm-title { font-family: "Playfair Display", serif; font-size: 1.45rem; text-align: center; margin-bottom: 8px; }
    .tm-sub { color: var(--text-secondary); text-align: center; font-size: .9rem; line-height: 1.5; margin: 0 auto 14px; max-width: 440px; }
    .tm-sub b { color: var(--text-primary); }
    .tm-packname { margin: 18px 0 10px; font-size: .75rem; letter-spacing: .16em; text-transform: uppercase; color: var(--text-secondary); font-weight: 700; text-align: center; }
    .tm-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 18px; }
    .tm-actions.tight { margin-top: 10px; }
    .tm-btn { background: var(--red-primary); color: #fff; border: none; border-radius: 999px; padding: 11px 24px; font: 700 .9rem "DM Sans", sans-serif; cursor: pointer; }
    .tm-btn:hover:not(:disabled) { background: var(--red-glow); }
    .tm-btn:disabled { opacity: .35; cursor: default; }
    .tm-btn.ghost { background: #1b1b1b; border: 1px solid var(--border-color); color: var(--text-primary); }
    .tm-msg { text-align: center; padding: 10px 12px; border-radius: 10px; margin: 0 0 14px; font-size: .9rem; background: #1b1b1b; }
    .tm-msg.bad { background: #3a1216; color: #ffb3ba; }
    .tm-msg.good { background: #10301b; color: #9be3b1; }
    .tm-field { display: block; max-width: 320px; margin: 0 auto; font-size: .8rem; color: var(--text-secondary); font-weight: 600; }
    .tm-field input { display: block; width: 100%; margin-top: 6px; padding: 11px 12px; border-radius: 10px; border: 1px solid var(--border-color); background: #0a0a0a; color: var(--text-primary); font: 500 1rem "DM Sans", sans-serif; }

    @keyframes tmFade { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: none; } }
    .tm-fade { animation: tmFade .28s ease; }
    .tp-grid { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }
    .tp-pick { background: none; border: none; padding: 0; cursor: pointer; }
    .tp-pick:hover .tp-card { outline: 2px solid #f5c542; }
    .tp-card { position: relative; display: inline-block; width: 92px; aspect-ratio: 5 / 7; border-radius: 8px; border: 2px solid var(--border-color); background: #050505; vertical-align: top; }
    .tp-card.wide { width: 128px; aspect-ratio: 7 / 5; }
    .tp-card.sq { width: 100px; aspect-ratio: 1 / 1; }
    .tp-card.big.sq { width: min(200px, 50vw); }
    .tp-card.big { width: min(190px, 48vw); }
    .tp-card.big.wide { width: min(270px, 70vw); }
    .tp-card > img:first-child { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 6px; }
    .tp-card.framed:not(.sq)::before { z-index: 1; content: ""; position: absolute; inset: 0; border-radius: 6px; pointer-events: none; }
    .tp-card.f-candy:not(.sq)::before { background: url(/images/card-frames/candy.gif) center / 100% 100% no-repeat; }
    .tp-card.f-candy.wide::before { background-image: url(/images/card-frames/candy-wide.gif); }
    .tp-label .tp-frame { display: block; color: #f5c542; }
    .tp-badge { z-index: 3; }
    .tp-card.r-rare { border-color: #4a90e2; }
    .tp-card.r-legendary { border-color: #f5c542; box-shadow: 0 0 14px rgba(245,197,66,.35); }
    .tp-card.r-sticker { border-color: transparent; }
    .tp-card.r-sticker > img:first-child { object-fit: contain; }
    .tp-badge { position: absolute; right: -7px; bottom: -7px; min-width: 26px; height: 26px; padding: 0 6px; border-radius: 13px; background: #fff; color: #111; font: 800 .75rem "DM Sans", sans-serif; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(0,0,0,.6); }
    .tp-back { position: absolute; left: -6px; bottom: -6px; width: 30%; aspect-ratio: 5 / 7; object-fit: cover; border-radius: 4px; border: 1px solid #000; box-shadow: 0 2px 5px rgba(0,0,0,.7); }
    .tp-reveal { display: flex; justify-content: center; margin: 12px 0; }
    .tp-label { margin-top: 8px; font-size: .8rem; line-height: 1.3; }
    .tp-label b { display: block; }
    .tp-label small { color: var(--text-secondary); }
    .tp-label.center { text-align: center; }
    .tp-want { display: flex; align-items: center; gap: 12px; justify-content: center; margin-bottom: 14px; text-align: left; }

    .ti-row { border: 1px solid var(--border-color); border-radius: 12px; padding: 14px; margin-bottom: 12px; background: #0c0c0c; }
    .ti-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; margin-bottom: 10px; }
    .ti-head span { color: var(--text-secondary); font-size: .8rem; }
    .ti-row.r-rare .ti-head b { color: #6aa9ee; }
    .ti-row.r-legendary .ti-head b { color: #f5c542; }
    .ti-bar { height: 8px; border-radius: 4px; background: #222; overflow: hidden; }
    .ti-bar i { display: block; height: 100%; background: var(--red-primary); }
    .ti-row.r-rare .ti-bar i { background: #4a90e2; }
    .ti-row.r-legendary .ti-bar i { background: #f5c542; }
    .ti-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 10px; font-size: .85rem; color: var(--text-secondary); }
    .ti-foot .tm-btn { padding: 8px 18px; white-space: nowrap; }
    .fr-sub { color: var(--text-secondary); font-size: .82rem; line-height: 1.45; margin: 0 0 12px; }
    .fr-row > .ti-head { margin-bottom: 4px; }
    .fr-rates { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 4px; }
    .fr-rate { border: 1px solid var(--border-color); border-radius: 999px; padding: 5px 12px; font-size: .78rem; color: var(--text-secondary); }
    .fr-rate b { color: var(--text-primary); }
    .fr-rate.r-rare { border-color: #4a90e2; } .fr-rate.r-legendary { border-color: #f5c542; }
    .fr-item { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid #1f1f1f; }
    .fr-rates + .fr-item { border-top: none; }
    .fr-item[hidden] { display: none; }
    .fr-item .tp-card { width: 50px; flex: 0 0 auto; }
    .fr-item .tp-card.wide { width: 66px; }
    .fr-pic { flex: 0 0 66px; display: flex; justify-content: center; }
    .fr-info { flex: 1 1 auto; min-width: 0; }
    .fr-info b { display: block; font-size: .88rem; line-height: 1.3; margin-bottom: 7px; }
    .fr-info small { display: block; margin-top: 6px; color: var(--text-secondary); font-size: .78rem; }
    .fr-info small.fr-need { color: #f5c542; margin-top: 3px; }
    .fr-item.r-rare .ti-bar i { background: #4a90e2; }
    .fr-item.r-legendary .ti-bar i { background: #f5c542; }
    .fr-item .tm-btn { padding: 8px 14px; font-size: .82rem; white-space: nowrap; }
    .fr-more { display: block; margin: 8px auto 0; background: none; border: none; color: var(--text-secondary); text-decoration: underline; font: 600 .82rem "DM Sans", sans-serif; cursor: pointer; padding: 6px 10px; }
    .fr-which { margin-top: 14px; margin-bottom: 0; }
    .fr-reveal { align-items: center; flex-wrap: wrap; gap: 16px; }
    .fr-pick { display: flex; justify-content: center; gap: 8px; margin-bottom: 6px; }

    .tr-item { border: 1px solid var(--border-color); border-radius: 12px; padding: 12px; margin-bottom: 12px; background: #0c0c0c; }
    .tr-who { font-weight: 600; text-align: center; margin-bottom: 10px; }
    .tr-who a { color: #f5c542; text-decoration: none; }
    .tr-cards { display: flex; align-items: flex-start; justify-content: center; gap: 12px; }
    .tr-cards > div { text-align: center; min-width: 0; max-width: 42%; }
    .tr-cards .tp-card.big { width: min(130px, 32vw); }
    .tr-cards .tp-card.big.wide { width: min(180px, 40vw); }
    .tr-lab { font-size: .7rem; letter-spacing: .14em; text-transform: uppercase; color: var(--text-secondary); font-weight: 700; margin-bottom: 6px; }
    .tr-arrows { font-size: 1.6rem; color: var(--text-secondary); align-self: center; max-width: none !important; }
    .tr-row { display: flex; align-items: center; gap: 10px; padding: 8px 10px; margin-bottom: 8px; }
    .tr-name { flex: 1 1 auto; min-width: 0; font-weight: 600; font-size: .9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tr-name a { color: #f5c542; text-decoration: none; }
    .tr-name small { display: block; font-weight: 500; color: var(--text-secondary); font-size: .72rem; white-space: normal; }
    .tr-upd.accepted .tr-name small { color: #4fc27d; }
    .tr-upd.declined .tr-name small { color: #ff6b76; }
    .tr-mini { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
    .tr-mini > div { text-align: center; }
    .tr-mini i { display: block; font-style: normal; font-size: .55rem; letter-spacing: .12em; text-transform: uppercase; color: var(--text-secondary); font-weight: 700; margin-bottom: 2px; }
    .tr-mini .tp-card { width: 38px; border-width: 1px; border-radius: 5px; }
    .tr-mini .tp-card.wide { width: 54px; }
    .tr-mini .tp-card > img:first-child { border-radius: 4px; }
    .tr-mini .tr-arrows { font-size: 1rem; align-self: flex-end; margin-bottom: 8px; }
    .tr-btns { display: flex; gap: 8px; flex: 0 0 auto; }
    .tr-circle { width: 34px; height: 34px; border-radius: 50%; border: 0; color: #fff; font-size: 1rem; font-weight: 800; line-height: 1; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .tr-circle.ok { background: #2e9e5b; }
    .tr-circle.no { background: #e33b48; }
    .tr-circle.static { cursor: default; width: 28px; height: 28px; font-size: .85rem; }
    .tr-circle:disabled { opacity: .5; cursor: default; }
    .tr-gift { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; font-size: .9rem; }
    .tr-gift a { color: #f5c542; text-decoration: none; font-weight: 600; }
    .tr-gift small { color: var(--text-secondary); }
    .tr-gift .tp-label { margin-top: 2px; }

    .cv-actions { margin-top: 14px; display: flex; flex-wrap: wrap; gap: 8px; }
    .cv-actions:empty { display: none; }
    .cv-act { background: #1b1b1b; color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 999px; padding: 8px 16px; font: 700 .8rem "DM Sans", sans-serif; cursor: pointer; }
    .cv-act:hover { background: var(--red-primary); border-color: var(--red-primary); }
    .cv-ownrow { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .cv-trade { background: #14301d; color: #4ade80; border: 1px solid #1f6b3a; border-radius: 999px; padding: 3px 12px; font: 700 .72rem "DM Sans", sans-serif; cursor: pointer; }
    .cv-trade:hover { background: #22c55e; border-color: #22c55e; color: #fff; }
    @media (max-width: 600px) { .cv-actions { justify-content: center; } .cv-ownrow { justify-content: center; } }
  `;
  document.head.appendChild(css);

  // lets pages without the Binder bar (Community, Profile) use the gift and trade pop-ups from the card viewer
  function setPacks(list) { packs = list || []; }
  return { mount, gift, propose, offerForWanted, refreshBadge, setPacks };
})();

window.PMTrade = PMTrade;
