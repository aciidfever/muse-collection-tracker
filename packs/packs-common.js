/* Shared code for the card packs pages (opening page and binder). */
const PM = (() => {
  const LOCAL_KEY = "museCardPacksOwned";
  let clerk = null, signedIn = false, counts = {};

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // a framed copy of a card is its own extra version; its back picture is the pack's first back.
  // The Frame Maker also gives the pack's other backs: "frame:showbiz:2" is the Showbiz frame with the album's 2nd back
  // to add a frame: add it here (id -> name, and the packs it belongs to), add its pictures to frameCss below, and add it to rollFrame
  const FRAMES = {
    "frame:candy": { name: "Christmas 2026", cls: "f-candy" },
    "frame:wow": { name: "Wow! Signal", cls: "f-wow", packs: ["The Wow! Signal"] },   // embers on legendary cards, plain on rares
    "frame:showbiz": { name: "Showbiz", cls: "f-showbiz", packs: ["Showbiz"] },
    "frame:plug": { name: "Plug In Baby", cls: "f-plug", packs: ["Origin of Symmetry"] },
    "frame:forks": { name: "Tuning Forks", cls: "f-forks", packs: ["Origin of Symmetry"] },
    "frame:horse": { name: "Knights of Cydonia", cls: "f-horse", packs: ["Black Holes and Revelations"] },
    "frame:person": { name: "Knights of Cydonia", cls: "f-person", packs: ["Black Holes and Revelations"] },
    "frame:hands": { name: "Invincible", cls: "f-hands", packs: ["Black Holes and Revelations"] },
    "frame:drones": { name: "Drones", cls: "f-drones", packs: ["Drones"] },
    "frame:hullabaloo": { name: "Hullabaloo", cls: "f-hullabaloo", packs: ["Hullabaloo"] },
    "frame:dog": { name: "Dog", cls: "f-dog", packs: ["Muse with Animals"] },
    "frame:cat": { name: "Cat", cls: "f-cat", packs: ["Muse with Animals"] }
  };
  const BASE_FRAMES = Object.keys(FRAMES), FRAME_IDS = [];
  for (const id of BASE_FRAMES) {
    FRAME_IDS.push(id);
    if (FRAMES[id].packs) for (let n = 2; n <= 9; n++) { FRAMES[id + ":" + n] = { ...FRAMES[id], back: n - 1 }; FRAME_IDS.push(id + ":" + n); }
  }
  const albumFrames = p => BASE_FRAMES.filter(id => FRAMES[id].packs && FRAMES[id].packs.includes(p.id));   // the frames that belong to one album
  const frameBacks = (p, id) => ((p.backs && p.backs.length) ? p.backs : [null]).map((b, i) => i ? id + ":" + (i + 1) : id);   // one frame with each of the album's backs
  // which of the album's backs a framed copy has ("" when there's only one, or the frame isn't an album frame)
  const frameBackNo = (p, id) => FRAMES[id] && FRAMES[id].packs && p && p.backs && p.backs.length > 1 ? (FRAMES[id].back || 0) + 1 : "";
  const isFrame = back => String(back || "").startsWith("frame:");
  const frameIn = key => { const back = String(key || "").split("||")[1]; return isFrame(back) ? back : ""; };   // the frame a card key is for, or ""
  const frameName = id => (FRAMES[id] || { name: "framed" }).name;   // what players see for the framed version
  const frameCls = id => FRAMES[id] ? " framed " + FRAMES[id].cls : "";
  // the frame shown for a card when someone owns it framed (the newest one if they have more than one)
  const frameOwned = (mine, rel) => framable(rel) ? FRAME_IDS.filter(id => (mine[keyOf(rel, id)] || 0) > 0).pop() || "" : "";
  const fileUrl = (p, rel) => { if (isFrame(rel)) rel = (p.backs && (p.backs[(FRAMES[rel] || {}).back || 0] || p.backs[0])) || rel; if (p.webp) rel = rel.replace(/\.gif$/i, ".webp"); return "/packs/" + [p.id, ...rel.split("/")].map(encodeURIComponent).join("/"); };
  const cardName = (rel, p) => (p && p.names && p.names[rel]) || rel.split("/").pop().replace(/\.[^.]+$/, "").replace(/ front$/i, "");
  const rarityOf = rel => { const r = rel.split("/")[0].toLowerCase(); return r === "stickers" ? "sticker" : r; };
  const allCards = p => ["common", "rare", "legendary", "sticker", "lyrics"].flatMap(r => (p.cards[r] || []));
  const totalCards = p => allCards(p).length;

  /* ---------- sign-in ---------- */
  async function token() {
    try { return await clerk.session.getToken(); } catch (e) { return null; }
  }
  function readLocal() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}; } catch (e) { return {}; }
  }
  function writeLocal(o) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(o)); } catch (e) {} }

  async function post(packId, cards, tok) {
    const t = tok || await token();
    if (!t) throw new Error("no token");
    const r = await fetch("/api/card-packs", {
      keepalive: true,
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
      body: JSON.stringify({ pack: packId, cards })
    });
    if (!r.ok) throw new Error("save failed");
  }

  let binderTester = false;   // the server says if this account may try the new binder
  async function loadCounts() {
    if (signedIn) {
      try {
        // move anything collected before signing in over to the account
        const local = readLocal();
        const packIds = Object.keys(local);
        if (packIds.length) {
          for (const id of packIds) await post(id, local[id]);
          writeLocal({});
        }
        const t = await token();
        const r = await fetch("/api/card-packs", { headers: { Authorization: "Bearer " + t } });
        const data = await r.json();
        if (data.success) { counts = withUnsaved(data.counts); binderTester = !!data.binder; return; }
      } catch (e) { /* fall through to local */ }
      signedIn = false;
    }
    counts = readLocal();
  }

  /* ---------- the pages bar (Packs / Binder / Community / Profile) ---------- */
  const TAB_ICONS = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/>',
    packs: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M6 8h12"/>',
    binder: '<rect x="4" y="4" width="12" height="16" rx="2"/><path d="M16 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-3"/>',
    community: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.2c2.6.3 4.5 2.4 4.5 5.8"/>',
    profile: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5"/>'
  };
  function mountTabs() {
    const host = document.getElementById("packTabs");
    if (!host) return;
    let active = host.dataset.active || "";
    if (active === "profile" && /[?&]u=/.test(location.search)) active = "community";
    const items = [["home", "Home", "/index.html"], ["packs", "Packs", "/packs/"], ["binder", "Binder", "/packs/binder.html"], ["community", "Community", "/packs/community.html"], ["profile", "Profile", "/packs/profile.html"]];
    host.className = "ptabs";
    host.innerHTML = items.map(([k, label, href]) => `<a class="ptab${k === active ? " active" : ""}" data-k="${k}" href="${href}"${k === active ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICONS[k]}</svg><span>${label}</span></a>`).join("");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountTabs); else mountTabs();

  // slide a row of tabs sideways without moving the page up or down
  function scrollTabTo(box, el, smooth) {
    if (!box || !el) return;
    const b = box.getBoundingClientRect(), e = el.getBoundingClientRect();
    box.scrollTo({ left: box.scrollLeft + (e.left - b.left) - (b.width - e.width) / 2, behavior: smooth ? "smooth" : "auto" });
  }

  // the little number on the Binder button when a trade or gift is waiting
  async function updateTabDot() {
    const tab = document.querySelector('.ptab[data-k="binder"]');
    if (!tab || !signedIn) return;
    try {
      const t = await token();
      const r = await fetch("/api/card-trading", { headers: { Authorization: "Bearer " + t } });
      const s = await r.json();
      if (!s || !s.success) return;
      let sg = "", st = [];
      try { sg = localStorage.getItem("pmGiftSeen") || ""; st = JSON.parse(localStorage.getItem("pmTradesSeen") || "[]"); } catch (e) {}
      const n = (s.incoming || []).length + (s.received || []).filter(g => String(g.at) > sg).length + (s.resolved || []).filter(x => !st.includes(x.id)).length;
      let d = tab.querySelector(".ptab-dot");
      if (!n) { if (d) d.remove(); return; }
      if (!d) { d = document.createElement("span"); d.className = "ptab-dot"; tab.appendChild(d); }
      d.textContent = n;
    } catch (e) {}
  }

  /* ---------- wishlist (hearts) ---------- */
  const wish = new Map();            // "pack\u0000rel" -> {pack, card}
  const wkey = (pack, rel) => pack + "\u0000" + rel;
  const isWished = (p, rel) => wish.has(wkey(p.id, rel));
  const wishedRels = p => [...wish.values()].filter(w => w.pack === p.id).map(w => w.card);
  async function loadWish() {
    wish.clear();
    if (!signedIn) return;
    try {
      const t = await token();
      const r = await fetch("/api/card-community?action=profile", { headers: { Authorization: "Bearer " + t } });
      const d = await r.json();
      if (d && d.success) (d.want || []).forEach(i => wish.set(wkey(i.pack, i.card), { pack: i.pack, card: i.card }));
    } catch (e) { /* wishlist just stays empty */ }
    paintHearts();
  }
  function paintHearts(root) {
    (root || document).querySelectorAll(".coll[data-pack][data-rel]").forEach(b => {
      const on = wish.has(wkey(b.dataset.pack, b.dataset.rel));
      let h = b.querySelector(".coll-heart");
      if (on && !h) { h = document.createElement("span"); h.className = "coll-heart"; h.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>'; h.setAttribute("aria-label", "On your wishlist"); b.appendChild(h); }
      else if (!on && h) h.remove();
    });
  }
  // returns {ok, on, error}
  async function toggleWish(p, rel) {
    const k = wkey(p.id, rel), had = wish.has(k);
    if (!had && wish.size >= 60) return { ok: false, on: false, error: "Your wishlist is full (60 cards)." };
    if (had) wish.delete(k); else wish.set(k, { pack: p.id, card: rel });
    paintHearts();
    try {
      const t = await token();
      const r = await fetch("/api/card-community", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
        body: JSON.stringify({ action: "list", kind: "want", items: [...wish.values()] })
      });
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error((d && d.error) || "failed");
      return { ok: true, on: !had };
    } catch (e) {
      if (had) wish.set(k, { pack: p.id, card: rel }); else wish.delete(k);
      paintHearts();
      return { ok: false, on: had, error: String(e.message || "Couldn't save your wishlist.") };
    }
  }

  /* ---------- favorites and binder looks ---------- */
  // a favorite is one exact version of a card. Favorites are locked: the server won't let them be traded, gifted or used up
  const FAV_BINDER = "~favorites";
  let favs = new Map(), looks = {};          // "pack|card key" -> pocket number, and pack -> { cover, stickers }
  const favKey = (packId, key) => packId + "|" + key;
  const isFav = (packId, key) => favs.has(favKey(packId, key));
  const favorites = () => [...favs].map(([k, slot]) => { const i = k.indexOf("|"); return { pack: k.slice(0, i), key: k.slice(i + 1), slot }; }).sort((a, b) => a.slot - b.slot);
  const lookOf = id => looks[id] || { cover: "red", stickers: [] };
  async function binderApi(method, body) {
    const t = await token();
    if (!t) throw new Error("Please sign in first.");
    const r = await fetch("/api/card-binder", { method, keepalive: true, headers: { "Content-Type": "application/json", Authorization: "Bearer " + t }, body: body ? JSON.stringify(body) : undefined });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.success) throw new Error(d.error || "That couldn't be saved. Please try again.");
    return d;
  }
  // the new binder (Favorites, covers, stickers, ultimate). false = only the site owner and the testers see it (also flip BINDER_PUBLIC in functions/lib/card-favorites.js)
  const BINDER_PUBLIC = false;
  const binderOn = () => BINDER_PUBLIC || isOwner() || binderTester;
  async function loadBinder() {
    if (!signedIn || !binderOn()) return;
    try {
      const d = await binderApi("GET");
      favs = new Map((d.favorites || []).map(f => [favKey(f.pack, f.card), f.slot]));
      looks = d.looks || {};
    } catch (e) { console.error("Couldn't load your favorites:", e); }
  }
  const tell = () => listeners.forEach(fn => { try { fn(); } catch (e) {} });
  async function toggleFav(packId, key) {
    const on = !isFav(packId, key);
    const d = await binderApi("POST", { action: "favorite", pack: packId, card: key, on });
    if (d.on) favs.set(favKey(packId, key), d.slot); else favs.delete(favKey(packId, key));
    tell();
    return d.on;
  }
  // move favorites around: [[pack, key, pocket], ...]
  async function arrangeFavs(moves) {
    const before = new Map(favs);
    moves.forEach(([p, k, slot]) => favs.set(favKey(p, k), slot));
    try { await binderApi("POST", { action: "arrange", slots: moves.map(([pack, card, slot]) => ({ pack, card, slot })) }); }
    catch (e) { favs = before; tell(); throw e; }
  }
  function saveLook(id, look) { looks[id] = look; return binderApi("POST", { action: "look", pack: id, ...look }); }

  const listeners = [];
  const onUpdate = fn => listeners.push(fn);
  let myUsername = null;
  let gateRecheck = null;
  async function refresh() {
    if (!signedIn) return;
    const t = await token();
    if (!t) return;
    const r = await fetch("/api/card-packs", { headers: { Authorization: "Bearer " + t } });
    const data = await r.json();
    if (data.success) { counts = withUnsaved(data.counts); listeners.forEach(fn => { try { fn(); } catch (e) {} });
      if (viewer && !viewer.hidden) showVersion();
    }
  }

  let readyPromise = null;
  function ready() { return readyPromise || (readyPromise = doReady()); }
  async function doReady() {
    if (document.readyState !== "complete") await new Promise(r => addEventListener("load", r));
    try {
      clerk = window.Clerk;
      if (clerk) {
        await clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } });
        signedIn = !!(clerk.isSignedIn && clerk.session);
        setupNav();
      }
    } catch (e) { console.error("Sign-in failed to load:", e); signedIn = false; }
    if (signedIn) { loadOutbox(); freshToken(); await flush(); }
    await loadCounts();
    await loadBinder();
    document.documentElement.classList.toggle("pm-out", !signedIn);
    loadWish();
    updateTabDot();
    setInterval(updateTabDot, 60000);
  }

  /* ---------- the log in / profile picture on the nav bar ---------- */
  async function updateNav() {
    const account = document.getElementById("navAccount");
    if (!account) return;
    document.getElementById("nav-profile-link")?.remove();
    const loginBtn = account.querySelector(".login-button");
    const signupBtn = account.querySelector(".signup-button");

    if (!clerk.isSignedIn || !clerk.user || !clerk.session) {
      if (loginBtn) loginBtn.style.display = "";
      if (signupBtn) signupBtn.style.display = "";
      return;
    }
    if (loginBtn) loginBtn.style.display = "none";
    if (signupBtn) signupBtn.style.display = "none";

    try {
      const t = await clerk.session.getToken();
      const response = await fetch("/api/profile", { headers: { Authorization: "Bearer " + t } });
      const result = await response.json();
      const profile = result.profile || result;
      const username = profile.username || clerk.user.username;
      myUsername = username || null;
      if (typeof gateRecheck === "function") gateRecheck();
      const avatarUrl = profile.avatar_url;

      const link = document.createElement("a");
      link.id = "nav-profile-link";
      link.className = "nav-profile-link";
      link.href = username ? "/user.html?username=" + encodeURIComponent(username) : "/profile.html";
      link.title = "My Profile";
      link.setAttribute("aria-label", "My Profile");
      const initial = (username || "M").charAt(0).toUpperCase();
      if (avatarUrl && /^https?:\/\//i.test(avatarUrl)) {
        const image = document.createElement("img");
        image.src = avatarUrl;
        image.alt = "Profile";
        image.onerror = () => { link.textContent = initial; };
        link.appendChild(image);
      } else {
        link.textContent = initial;
      }
      document.getElementById("nav-profile-link")?.remove();
      account.appendChild(link);
    } catch (e) { console.error("Navigation profile error:", e); }
  }

  function setupNav() {
    updateNav();
    const startedSignedIn = signedIn;
    clerk.addListener(() => {
      updateNav();
      // signing in or out: reload so the right collection is shown
      if (!!(clerk.isSignedIn && clerk.session) !== startedSignedIn) {
        // reload at most once every 20 seconds, so it can never loop
        let last = 0; try { last = +sessionStorage.getItem("pmReload") || 0; } catch (e) {}
        if (Date.now() - last > 20000) { try { sessionStorage.setItem("pmReload", Date.now()); } catch (e) {} location.reload(); }
      }
    });
  }

  // the buttons work as soon as the page is there, whatever else is still loading
  function wireButtons() {
    const go = (btn, open) => btn?.addEventListener("click", async e => {
      e.preventDefault();
      await ready();
      if (clerk && clerk[open]) clerk[open]();
      else alert("Sign-in couldn't load. Please refresh the page and try again.");
    });
    go(document.querySelector(".login-button"), "openSignIn");
    go(document.querySelector(".signup-button"), "openSignUp");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wireButtons); else wireButtons();

  /* ---------- saving pulls: kept safe until the server has them ---------- */
  let pending = {}, inflight = {}, flushing = false, flushTimer = null, lastTok = null, lastTokAt = 0;
  const outboxKey = () => "pmOutbox:" + ((clerk && clerk.user && clerk.user.id) || "");
  function loadOutbox() { try { pending = JSON.parse(localStorage.getItem(outboxKey())) || {}; } catch (e) { pending = {}; } }
  function saveOutbox() { try { localStorage.setItem(outboxKey(), JSON.stringify(pending)); } catch (e) {} }
  function addTo(box, packId, rel, n) { (box[packId] = box[packId] || {})[rel] = (box[packId][rel] || 0) + n; }
  // what the server says, plus anything still on its way, so the numbers never jump back
  function withUnsaved(server) {
    const out = JSON.parse(JSON.stringify(server || {}));
    for (const box of [pending, inflight]) for (const [pk, cs] of Object.entries(box)) for (const [rel, n] of Object.entries(cs)) if (n > 0) addTo(out, pk, rel, n);
    return out;
  }
  async function freshToken() { const t = await token(); if (t) { lastTok = t; lastTokAt = Date.now(); } return t; }
  async function flush(leaving) {
    if (flushing || !signedIn) return;
    let tok = null;
    if (leaving) { if (!lastTok || Date.now() - lastTokAt > 50000) return; tok = lastTok; }
    const packIds = Object.keys(pending).filter(k => Object.keys(pending[k]).length);
    if (!packIds.length) return;
    flushing = true;
    let failed = false;
    try {
      for (const pk of packIds) {
        const send = {};
        for (const [rel, n] of Object.entries(pending[pk]).slice(0, 100)) send[rel] = Math.min(n, 50);
        for (const [rel, n] of Object.entries(send)) { pending[pk][rel] -= n; if (pending[pk][rel] <= 0) delete pending[pk][rel]; addTo(inflight, pk, rel, n); }
        if (!Object.keys(pending[pk]).length) delete pending[pk];
        saveOutbox();
        try { await post(pk, send, tok); }
        catch (e) { failed = true; for (const [rel, n] of Object.entries(send)) addTo(pending, pk, rel, n); saveOutbox(); }
        finally { for (const [rel, n] of Object.entries(send)) { inflight[pk][rel] -= n; if (inflight[pk][rel] <= 0) delete inflight[pk][rel]; } }
        if (failed) break;
      }
    } finally { flushing = false; }
    if (failed) { clearTimeout(flushTimer); flushTimer = setTimeout(() => flush(), 8000); }
    else if (Object.keys(pending).length) flush();
  }
  function scheduleFlush() { clearTimeout(flushTimer); flushTimer = setTimeout(() => flush(), 500); }
  addEventListener("pagehide", () => flush(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(true); });

  function addPull(packId, rel) {
    (counts[packId] = counts[packId] || {})[rel] = (counts[packId][rel] || 0) + 1;
    if (signedIn) {
      addTo(pending, packId, rel, 1); saveOutbox(); freshToken(); scheduleFlush();
    } else {
      const local = readLocal();
      (local[packId] = local[packId] || {})[rel] = (local[packId][rel] || 0) + 1;
      writeLocal(local);
    }
  }

  // how many packs have been opened (not shown with the new binder; stored as a hidden entry next to the cards)
  const OPENED = "~opened";
  function addOpened(packId) { addPull(packId, OPENED); }
  const openedCount = p => (counts[p.id] || {})[OPENED] || 0;

  // a "version" of a card is the card plus one of the pack's backs
  const keyOf = (rel, back) => back ? rel + "||" + back : rel;
  const versions = p => (p.backs && p.backs.length ? p.backs : [null]);
  // a sticker card has just one version: its own back. Every other card has one version per pack back.
  const baseVersionsOf = (p, rel) => (rarityOf(rel) === "sticker" || rarityOf(rel) === "lyrics") ? [(p.stickerBacks && p.stickerBacks[rel]) || null] : versions(p);
  const framable = rel => ["common", "rare", "legendary"].includes(rarityOf(rel));
  let startFramed = null;   // the next card opened should start on its framed version (tapped from someone's binder)
  const preferFramed = (p, rel, frame) => { startFramed = { card: p.id + "|" + rel, frame }; };
  const forcedFrame = new Set();   // framed versions we were asked to show (opened from someone else's list)
  // can a copy of this version be given away? Normally you keep one; a framed card can go even if it's your only one
  const canSpare = (back, n) => n > (isFrame(back) ? 0 : 1);
  // can this copy leave your collection? Not if it's your last one, and never if it's a favorite
  const canGive = (p, rel, back, n) => canSpare(back, n) && !isFav(p.id, keyOf(rel, back));
  // chance that a pulled rare/legendary card comes out with the Christmas frame (0.05 = 5%)
  const FRAME_CHANCE = 0.05, OWNER_CHANCE = 0.15, OWNER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";   // the site owner gets 15% for every frame
  const isOwner = () => !!(window.Clerk && window.Clerk.user && window.Clerk.user.id === OWNER_ID);
  const chanceOr = chance => window.Clerk && window.Clerk.user && window.Clerk.user.id === OWNER_ID ? OWNER_CHANCE : chance;
  // limited edition: can only be pulled until Dec 31, 2026 at 12:59 PM CST (that is 18:59 UTC). Cards already pulled stay forever.
  const FRAME_ENDS = Date.UTC(2026, 11, 31, 18, 59, 0);
  const frameChance = () => Date.now() >= FRAME_ENDS ? 0 : chanceOr(FRAME_CHANCE);
  // Wow! Signal frame: only from its own pack, no end date. 15% for everyone until Jan 1, 2027 at 3:20 AM CST (09:20 UTC), then 5%
  const WOW_BOOST_ENDS = Date.UTC(2027, 0, 1, 9, 20, 0);
  const wowChance = () => Date.now() < WOW_BOOST_ENDS ? 0.15 : 0.05;
  // Showbiz frame: only from its own pack, no end date. 15% for everyone until Jan 1, 2027 at 5:20 PM CST (23:20 UTC), then 5%
  const SHOWBIZ_BOOST_ENDS = Date.UTC(2027, 0, 1, 23, 20, 0);
  const showbizChance = () => Date.now() < SHOWBIZ_BOOST_ENDS ? 0.15 : 0.05;
  // Dog and Cat frames: only from Muse with Animals, no end date. 15% for everyone until Jan 1, 2027 at 8:20 PM CST (02:20 UTC on Jan 2), then 5%. The two share it evenly
  const ANIMALS_BOOST_ENDS = Date.UTC(2027, 0, 2, 2, 20, 0);
  const animalsChance = () => Date.now() < ANIMALS_BOOST_ENDS ? 0.15 : 0.05;
  // Hullabaloo, Origin of Symmetry, Black Holes and Drones frames: no end date. 15% for everyone until Jan 2, 2027 at 4:30 PM CST (22:30 UTC), then 5%. Frames of the same album share it evenly
  const JAN_BOOST_ENDS = Date.UTC(2027, 0, 2, 22, 30, 0);
  const janChance = () => Date.now() < JAN_BOOST_ENDS ? 0.15 : 0.05;
  const ALBUM_FRAMES = [
    { ids: ["frame:wow"], chance: wowChance },
    { ids: ["frame:showbiz"], chance: showbizChance },
    { ids: ["frame:dog", "frame:cat"], chance: animalsChance },
    { ids: ["frame:hullabaloo"], chance: janChance },
    { ids: ["frame:plug", "frame:forks"], chance: janChance },
    { ids: ["frame:horse", "frame:person", "frame:hands"], chance: janChance },
    { ids: ["frame:drones"], chance: janChance }
  ];
  const COMMON_FRAME_CHANCE = 0.01;   // common cards: 1% for everyone, album frames only
  // which frame, if any, a freshly pulled card comes out with: one roll, and each frame has its own share of it
  const rollFrame = (p, rarity) => {
    const common = rarity === "common";
    if (!common && rarity !== "rare" && rarity !== "legendary") return "";
    const shares = common ? [] : [["frame:candy", frameChance()]];
    for (const a of ALBUM_FRAMES) for (const id of a.ids) if (FRAMES[id].packs.includes(p.id)) shares.push([id, (common ? COMMON_FRAME_CHANCE : chanceOr(a.chance())) / a.ids.length]);
    let roll = Math.random();
    for (const [id, chance] of shares) { if (roll < chance) return id; roll -= chance; }
    return "";
  };
  const hasFramed = (p, rel) => frameOwned(counts[p.id] || {}, rel);
  // the framed version only shows in the list once you have pulled it
  const versionsOf = (p, rel) => {
    const base = baseVersionsOf(p, rel);
    if (!framable(rel)) return base;
    const mine = counts[p.id] || {};
    return [...base, ...FRAME_IDS.filter(id => (mine[keyOf(rel, id)] || 0) > 0 || forcedFrame.has(p.id + "|" + rel + "|" + id))];
  };
  function versionCount(p, rel, i) {
    const mine = counts[p.id] || {};
    const back = versionsOf(p, rel)[i];
    let n = mine[keyOf(rel, back)] || 0;
    if (i === 0 && back) n += mine[rel] || 0;   // cards collected before backs were tracked
    return n;
  }
  // true when you hold 2 or more of any single version of the card
  const hasExtra = (p, rel) => versionsOf(p, rel).some((b, i) => versionCount(p, rel, i) > 1 && !isFav(p.id, keyOf(rel, b)));
  const countOf = (p, rel) => versionsOf(p, rel).reduce((n, b, i) => n + versionCount(p, rel, i), 0);
  const ownedCount = p => allCards(p).filter(rel => countOf(p, rel) > 0).length;
  // master set = every card in every version (back)
  const masterTotal = p => allCards(p).reduce((n, rel) => n + baseVersionsOf(p, rel).length, 0);
  const masterOwned = p => allCards(p).reduce((n, rel) => n + baseVersionsOf(p, rel).filter((b, i) => versionCount(p, rel, i) > 0).length, 0);

  // ultimate = the master set, plus every card in every version in every one of the album's own frames
  const framedKeys = (p, rel) => framable(rel) ? albumFrames(p).flatMap(id => frameBacks(p, id)) : [];
  const ultimateTotal = p => masterTotal(p) + allCards(p).reduce((n, rel) => n + framedKeys(p, rel).length, 0);
  const framedHeld = (p, mine) => allCards(p).reduce((n, rel) => n + framedKeys(p, rel).filter(id => (mine[keyOf(rel, id)] || 0) > 0).length, 0);
  const ultimateOwned = p => masterOwned(p) + framedHeld(p, counts[p.id] || {});

  function renderAuthNote(el) {
    if (signedIn || !clerk) { el.innerHTML = ""; return; }
    el.innerHTML = `<p class="auth-note">Your cards are saved on this device only. <button type="button" class="link-button" id="signInBtn">Sign in</button> to keep them on your account and show up on other members' lists.</p>`;
    el.querySelector("#signInBtn").addEventListener("click", () => clerk.openSignIn());
  }

  /* ---------- the grid of cards (popup + binder) ---------- */
  function renderGrid(el, p) {
    el.innerHTML = allCards(p).map(rel => {
      const n = countOf(p, rel);
      return `<button type="button" class="coll r-${richRarity(rel)}${n ? "" : " missing"}${frameCls(hasFramed(p, rel))}" data-pack="${esc(p.id)}" data-rel="${esc(rel)}" aria-label="${esc(cardName(rel, p))}">
        <img loading="lazy" alt="" src="${esc(fileUrl(p, rel))}">
        ${n > 1 ? `<span class="coll-badge">x${n}</span>` : ""}
      </button>`;
    }).join("");
    el.querySelectorAll(".coll").forEach(btn => {
      const img = btn.querySelector("img");
      const check = () => { if (img.naturalWidth > img.naturalHeight * 1.05) btn.classList.add("wide"); else if (Math.abs(img.naturalWidth - img.naturalHeight) <= img.naturalHeight * 0.05) btn.classList.add("sq"); };
      if (img.complete) check(); else img.addEventListener("load", check);
      btn.addEventListener("click", () => viewCard(p, btn.dataset.rel, navFrom(btn, () => p)));
    });
    paintHearts(el);
  }
  const richRarity = rel => rarityOf(rel);

  /* ---------- card viewer ---------- */
  let viewer = null;
  function buildViewer() {
    viewer = document.createElement("div");
    viewer.className = "cv";
    viewer.hidden = true;
    viewer.innerHTML = `
      <div class="cv-panel" role="dialog" aria-modal="true">
        <button class="cv-close" type="button" aria-label="Close">&times;</button>
        <div class="cv-stage">
          <div class="cv-hint">Tap the card to flip it</div>
          <div class="cv-card" id="cvCard" role="button" tabindex="0" aria-label="Tap to flip the card">
            <div class="cv-inner">
              <div class="cv-face cv-back"><div class="cv-backart"></div></div>
              <div class="cv-face cv-front"></div>
            </div>
          </div>
          <div class="cv-nav" id="cvNav">
            <button type="button" class="cv-arrow" id="cvPrev" aria-label="Previous version">&#8592;</button>
            <span class="cv-ver" id="cvVer"></span>
            <button type="button" class="cv-arrow" id="cvNext" aria-label="Next version">&#8594;</button>
          </div>
        </div>
        <div class="cv-info">
          <div class="cv-name"></div>
          <div class="cv-rarity"></div>
          <div class="cv-you"></div>
          <div class="cv-actions"></div>
          <div class="cv-owned-title">Also owned by</div>
          <div class="cv-owners"></div>
        </div>
      </div>`;
    viewer.insertAdjacentHTML("beforeend", '<button type="button" class="cv-side cv-sprev" aria-label="Previous card">&#10094;</button><button type="button" class="cv-side cv-snext" aria-label="Next card">&#10095;</button>');
    viewer.querySelector(".cv-sprev").addEventListener("click", () => stepCard(-1));
    viewer.querySelector(".cv-snext").addEventListener("click", () => stepCard(1));
    document.addEventListener("keydown", e => { if (viewer.hidden) return; if (e.key === "ArrowLeft") stepCard(-1); else if (e.key === "ArrowRight") stepCard(1); });
    document.body.appendChild(viewer);
    const close = () => { viewer.hidden = true; document.body.style.overflow = ""; };
    viewer.querySelector(".cv-close").addEventListener("click", close);
    viewer.addEventListener("click", e => { if (e.target === viewer) close(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !viewer.hidden) close(); });
    const card = viewer.querySelector("#cvCard");
    const flip = () => card.classList.toggle("flipped");
    viewer.querySelector("#cvPrev").addEventListener("click", () => stepVersion(-1));
    viewer.querySelector("#cvNext").addEventListener("click", () => stepVersion(1));
    card.addEventListener("click", flip);
    card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
  }

  let vp = null, vrel = null, vi = 0, vtoken = 0;

  // when looking at someone's wishlist, only the versions they still need can be stepped through
  const allowedVersions = () => {
    const all = versionsOf(vp, vrel).map((b, i) => i);
    if (!vwanter || !vwanter.m || !vwanter.m.length) return all;
    const ok = all.filter(i => vwanter.m.includes(keyOf(vrel, versionsOf(vp, vrel)[i])));
    return ok.length ? ok : all;
  };
  function stepVersion(d) {
    const ok = allowedVersions();
    const at = Math.max(0, ok.indexOf(vi));
    vi = ok[(at + d + ok.length) % ok.length];
    showVersion();
  }

  async function showVersion() {
    const p = vp, rel = vrel, back = versionsOf(p, rel)[vi];
    const my = ++vtoken;
    const card = viewer.querySelector("#cvCard");
    viewer.querySelector(".cv-backart").style.backgroundImage = back ? `url('${fileUrl(p, back)}')` : "";
    const total = versionsOf(p, rel).length;
    const okCount = allowedVersions().length;
    viewer.querySelector("#cvNav").style.visibility = okCount > 1 && !vtrader ? "visible" : "hidden";
    viewer.querySelector("#cvVer").textContent = isFrame(back) ? frameName(back) + (frameBackNo(p, back) ? ` · Back ${frameBackNo(p, back)}` : "") : total > 1 ? `Version ${vi + 1} of ${total}` : "";
    card.classList.remove("framed", ...FRAME_IDS.map(id => FRAMES[id].cls));
    if (FRAMES[back] && !card.classList.contains("sq")) card.classList.add("framed", FRAMES[back].cls);
    const n = versionCount(p, rel, vi);
    viewer.querySelector(".cv-you").textContent = n ? (n > 1 ? `You own ${n} of this version` : "You own this version") : "You don't own this version yet";
    const actions = viewer.querySelector(".cv-actions");
    actions.innerHTML = "";
    if (vwanter && signedIn && vwanter.u !== myUsername) {
      // opened from someone's "Looking For" list: offer to gift them this card from your own collection
      const g = document.createElement("button");
      g.type = "button"; g.className = "cv-act";
      if (window.PMTrade && canGive(p, rel, back, n)) {
        g.textContent = "Gift to " + vwanter.n;
        g.addEventListener("click", () => PMTrade.gift(p, rel, back, vwanter.u));
      } else {
        g.textContent = "No extra to gift";
        g.disabled = true;
      }
      actions.appendChild(g);
      if (window.PMTrade) {
        const t = document.createElement("button");
        t.type = "button"; t.className = "cv-act";
        t.textContent = "Trade with " + vwanter.n;
        t.addEventListener("click", () => PMTrade.offerForWanted(p, rel, vwanter.u, vwanter.n));
        actions.appendChild(t);
      }
      if (total > 1) {
        const hint = document.createElement("div");
        hint.className = "cv-none";
        hint.textContent = vwanter.n + " is looking for this card. Use the arrows to check each version you own.";
        actions.appendChild(hint);
      } else if (!canGive(p, rel, back, n)) {
        const hint = document.createElement("div");
        hint.className = "cv-none";
        hint.textContent = vwanter.n + " is looking for this card. You'll need 2 or more copies to gift one.";
        actions.appendChild(hint);
      }
    } else if (signedIn && window.PMTrade && canGive(p, rel, back, n)) {
      const g = document.createElement("button");
      g.type = "button"; g.className = "cv-act"; g.textContent = "Gift a copy";
      g.addEventListener("click", () => PMTrade.gift(p, rel, back));
      actions.appendChild(g);
    }
    if (vtrader && signedIn && vtrader.u !== myUsername && window.PMTrade) {
      const o = document.createElement("button");
      o.type = "button"; o.className = "cv-act";
      o.textContent = "Offer Trade";
      o.addEventListener("click", () => PMTrade.propose(p, rel, back, vtrader.u, vtrader.n));
      actions.appendChild(o);
    }
    if (signedIn && binderOn() && !vwanter && !vtrader && n) {
      const f = document.createElement("button"), on = isFav(p.id, keyOf(rel, back));
      f.type = "button"; f.className = "cv-act cv-fav" + (on ? " on" : "");
      f.title = on ? "Favorites are locked, so this version can't be traded or gifted. Click to take it out of your Favorites." : "Favorites go in their own binder and can't be traded away";
      f.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l2.8 6 6.5.8-4.8 4.5 1.3 6.5L12 17.4l-5.8 3.2 1.3-6.5L2.7 9.6l6.5-.8z"/></svg> ${on ? "In your favorites" : "Add to favorites"}`;
      f.addEventListener("click", async () => {
        f.disabled = true;
        try { await toggleFav(p.id, keyOf(rel, back)); if (my === vtoken) showVersion(); }
        catch (e) { f.textContent = e.message; setTimeout(() => { if (my === vtoken) showVersion(); }, 2800); }
      });
      actions.appendChild(f);
    }
    if (signedIn && !vwanter && !vtrader) {
      const w = document.createElement("button");
      w.type = "button"; w.className = "cv-act cv-wish";
      const label = () => { w.classList.toggle("on", isWished(p, rel)); w.innerHTML = isWished(p, rel) ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg> On your wishlist' : '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg> Add to wishlist'; };
      label();
      w.addEventListener("click", async () => {
        w.disabled = true;
        const res = await toggleWish(p, rel);
        w.disabled = false; label();
        if (!res.ok) { w.textContent = res.error; setTimeout(label, 2500); }
      });
      actions.appendChild(w);
    }
    const owners = viewer.querySelector(".cv-owners");
    owners.textContent = "Loading...";
    try {
      const resp = await fetch(`/api/card-packs?pack=${encodeURIComponent(p.id)}&card=${encodeURIComponent(keyOf(rel, back))}`);
      const data = await resp.json();
      if (my !== vtoken) return;
      // people with spare copies first
      const list = (data.owners || []).slice().sort((a, b) => (b.count > 1) - (a.count > 1) || b.count - a.count);
      const phone = window.matchMedia && matchMedia("(max-width: 600px)").matches;
      const PER = 6;
      let page = 0;
      const row = (o, k) => {
        const canTrade = signedIn && window.PMTrade && o.count > 1 && !o.favorite && o.username !== myUsername;
        return `<div class="cv-ownrow"><a class="cv-owner" href="/user.html?username=${encodeURIComponent(o.username)}">${esc(o.display_name || o.username)}${o.count > 1 ? ` <span>x${o.count}</span>` : ""}${o.favorite && binderOn() ? ` <span class="cv-locked" title="One of their favorites, so it can't be traded">&#9733;</span>` : ""}</a>${canTrade ? `<button type="button" class="cv-trade" data-k="${k}">Offer trade</button>` : ""}</div>`;
      };
      const wire = () => {
        owners.querySelectorAll(".cv-trade").forEach(btn => btn.addEventListener("click", () => {
          const o = list[+btn.dataset.k];
          PMTrade.propose(p, rel, back, o.username, o.display_name);
        }));
        owners.querySelectorAll(".cv-pg").forEach(b => b.addEventListener("click", () => { page += +b.dataset.d; draw(); fitViewer(); }));
      };
      const draw = () => {
        if (!list.length) { owners.innerHTML = `<span class="cv-none">No one yet</span>`; return; }
        if (!phone || list.length <= PER) { owners.innerHTML = list.map(row).join(""); wire(); return; }
        const pages = Math.ceil(list.length / PER);
        owners.innerHTML = list.slice(page * PER, page * PER + PER).map((o, i) => row(o, page * PER + i)).join("") +
          `<div class="cv-pager"><button type="button" class="cv-pg" data-d="-1" aria-label="Previous people"${page === 0 ? " disabled" : ""}>&#9664;</button><span>${page + 1} / ${pages}</span><button type="button" class="cv-pg" data-d="1" aria-label="More people"${page >= pages - 1 ? " disabled" : ""}>&#9654;</button></div>`;
        wire();
      };
      draw();
      fitViewer();
    } catch (e) {
      if (my === vtoken) owners.innerHTML = `<span class="cv-none">Couldn't load the list</span>`;
    }
  }

  // on phones, shrink the card until the whole viewer fits on the screen (no scrolling)
  function fitViewer() {
    if (!viewer || viewer.hidden) return;
    const card = viewer.querySelector("#cvCard");
    card.style.width = "";
    if (!(window.matchMedia && matchMedia("(max-width: 600px)").matches)) return;
    const panel = viewer.querySelector(".cv-panel");
    const avail = Math.min(innerHeight, window.visualViewport ? visualViewport.height : innerHeight) - 4;
    for (let i = 0; i < 5; i++) {
      const need = panel.getBoundingClientRect().height + 16;
      const over = need - avail;
      if (over <= 0) break;
      const r = card.getBoundingClientRect();
      if (r.height <= 110) break;
      const nh = Math.max(110, r.height - over - 2);
      card.style.width = (r.width * nh / r.height) + "px";
    }
  }
  addEventListener("resize", () => fitViewer());
  if (window.visualViewport) visualViewport.addEventListener("resize", () => fitViewer());

  // the cards sitting next to a tapped card, so the viewer can step through them
  function navFrom(btn, resolve) {
    const els = [...btn.parentElement.querySelectorAll(".coll[data-rel]")];
    const items = [], at = [];
    els.forEach(b => { const q = resolve(b.dataset.pack); if (q) { if (b === btn) at.push(items.length); items.push({ p: q, rel: b.dataset.rel, wanter: b.dataset.wu ? { u: b.dataset.wu, n: b.dataset.wn || b.dataset.wu, m: (() => { try { return b.dataset.wm ? JSON.parse(b.dataset.wm) : null; } catch (e) { return null; } })() } : null, trader: b.dataset.tu ? { u: b.dataset.tu, n: b.dataset.tn || b.dataset.tu, key: b.dataset.tk || "" } : null }); } });
    return { items, i: at.length ? at[0] : 0 };
  }
  let vnav = null;
  function stepCard(d) {
    if (!vnav || viewer.hidden) return;
    const n = vnav.i + d;
    if (n < 0 || n >= vnav.items.length) return;
    viewCard(vnav.items[n].p, vnav.items[n].rel, { items: vnav.items, i: n });
  }
  let vwanter = null, vtrader = null;
  async function viewCard(p, rel, nav) {
    const cur = nav && nav.items && nav.items[nav.i] ? nav.items[nav.i] : null;
    vwanter = cur ? cur.wanter || null : null;
    vtrader = cur ? cur.trader || null : null;
    vnav = nav && nav.items && nav.items.length > 1 ? nav : null;
    if (!viewer) buildViewer();
    const card = viewer.querySelector("#cvCard");
    const src = fileUrl(p, rel);
    let sq = false;
    const wide = await new Promise(res => {
      const im = new Image();
      im.onload = () => { sq = Math.abs(im.naturalWidth - im.naturalHeight) <= im.naturalHeight * 0.05; res(im.naturalWidth > im.naturalHeight * 1.05); };
      im.onerror = () => res(false);
      im.src = src;
    });
    vp = p; vrel = rel; vi = 0;
    forcedFrame.clear();
    const started = startFramed && startFramed.card === p.id + "|" + rel ? startFramed.frame : "";
    if (started) forcedFrame.add(p.id + "|" + rel + "|" + started);
    // if you own the framed version, it is the one shown first
    if ((hasFramed(p, rel) || started) && !vtrader && !vwanter) vi = versionsOf(p, rel).indexOf(started || hasFramed(p, rel));
    startFramed = null;
    if (cur && cur.key) { const at = versionsOf(p, rel).indexOf(cur.key.split("||")[1] || null); if (at >= 0) vi = at; }   // opened on one exact version
    if (vtrader && frameIn(vtrader.key)) forcedFrame.add(p.id + "|" + rel + "|" + frameIn(vtrader.key));
    if (vtrader && vtrader.key.includes("||")) { const at = versionsOf(p, rel).indexOf(vtrader.key.split("||")[1]); if (at >= 0) vi = at; }
    if (vwanter && vwanter.m && vwanter.m.length) vi = allowedVersions()[0];
    card.className = "cv-card r-" + rarityOf(rel) + (wide ? " wide" : "") + (sq ? " sq" : "");
    viewer.querySelector(".cv-front").style.backgroundImage = `url('${src}')`;
    viewer.querySelector(".cv-name").textContent = cardName(rel, p);
    const r = rarityOf(rel);
    const rEl = viewer.querySelector(".cv-rarity");
    rEl.textContent = r;
    rEl.className = "cv-rarity r-" + r;
    viewer.querySelector(".cv-panel").classList.toggle("is-wide", !!wide);
    viewer.querySelector(".cv-sprev").style.display = vnav ? "" : "none";
    viewer.querySelector(".cv-snext").style.display = vnav ? "" : "none";
    if (vnav) { viewer.querySelector(".cv-sprev").disabled = vnav.i === 0; viewer.querySelector(".cv-snext").disabled = vnav.i === vnav.items.length - 1; }
    viewer.hidden = false;
    document.body.style.overflow = "hidden";
    viewer.scrollTop = 0;
    showVersion();
    fitViewer();
    requestAnimationFrame(fitViewer);
  }

  /* ---------- styles for the pieces above ---------- */
  // Frames where the photo is made smaller so it only fills the open space inside the frame.
  // Pictures: images/card-frames/<file>.webp (upright), -wide.webp (sideways cards) and -sideways.webp (the same, turned on its side, for the pack opening page).
  // up / wide: where the photo goes, in % of the card: left, top, width, height, then how far down the photo sits when it is a background picture.
  // over: the frame has a see-through margin and parts that hang over the card's edge, so nothing else is drawn round it.
  // embers: a second, moving picture under the frame, on legendary cards only.
  const FITTED = [
    { cls: "f-wow", file: "wow", v: 2, embers: true, color: "#14060a", up: [4.667, 10.476, 90.667, 89.524, 112.2], wide: [3.333, 15.333, 93.333, 84.667, 230] },
    { cls: "f-showbiz", file: "showbiz", v: 1, color: "#03101f", up: [4.333, 6.905, 91.333, 91.333, 79.7], wide: [3.095, 9.667, 93.81, 90.333, 156] },
    { cls: "f-plug", file: "plug", v: 1, over: true, up: [6.5, 4.643, 87, 90.714], wide: [4.643, 6.5, 90.714, 87] },
    { cls: "f-forks", file: "forks", v: 1, over: true, up: [6.5, 4.643, 87, 90.238], wide: [4.643, 6.5, 90.714, 86.333] },
    { cls: "f-horse", file: "horse", v: 1, over: true, up: [6.5, 4.643, 87, 90.714], wide: [4.643, 6.5, 90.714, 87] },
    { cls: "f-person", file: "person", v: 1, over: true, up: [6.5, 4.643, 87, 90.714], wide: [4.643, 6.5, 90.714, 87] },
    { cls: "f-hands", file: "hands", v: 1, over: true, up: [6.5, 4.643, 87, 90.714], wide: [4.643, 6.5, 90.714, 87] },
    { cls: "f-drones", file: "drones", v: 1, over: true, up: [6.5, 9.643, 87, 85.714], wide: [4.643, 13.5, 90.714, 80] },
    { cls: "f-hullabaloo", file: "hullabaloo", v: 1, over: true, up: [7.167, 10.357, 85.667, 84.524], wide: [7.024, 13.833, 85.952, 79.333] },
    { cls: "f-dog", file: "dog", v: 2, over: true, up: [13.667, 12.619, 73, 74.762], wide: [8.214, 13, 83.571, 79.333] },
    { cls: "f-cat", file: "cat", v: 2, over: true, up: [13.667, 12.619, 73, 74.762], wide: [8.214, 13, 83.571, 79.333] }
  ];
  const fittedCss = f => {
    const layer = name => `url(/images/card-frames/${name}.webp?v=${f.v}) center / 100% 100% no-repeat`;
    const pics = (part, embers) => layer(f.file + part) + (embers ? ", " + layer(f.file + "-embers" + part) : "");
    const on = (sel, after) => [["", ""], [".wide", "-wide"]].map(([wide, part]) => `
      ${sel}.framed.${f.cls}${wide}:not(.sq)${after} { background: ${pics(part)}; }
      ${f.embers ? `${sel}.framed.${f.cls}.r-legendary${wide}:not(.sq)${after} { background: ${pics(part, true)}; }` : ""}`).join("");
    const box = ([l, t, w, h], force) => `left: ${l}%; top: ${t}%; width: ${w}%${force}; height: ${h}%${force};`;
    const c = "." + f.cls;
    // a soft glow in the rarity's colour follows the shape of the frame, in place of the usual card border
    const glow = (sel, px) => `${sel} { filter: none; } ${sel.replace(c, c + ".r-rare")} { filter: drop-shadow(0 0 ${px}px rgba(74,144,226,.75)); } ${sel.replace(c, c + ".r-legendary")} { filter: drop-shadow(0 0 ${px}px rgba(245,197,66,.85)); }`;
    const clear = "border-color: transparent; background-color: transparent; box-shadow: none;";
    const overCss = !f.over ? "" : `
    .coll.framed${c}:not(.sq), .tp-card.framed${c}:not(.sq) { ${clear} }
    .coll.framed${c}:not(.sq) > img, .tp-card.framed${c}:not(.sq) > img:first-child { border-radius: 0; }
    .cv-card.framed${c}:not(.sq) .cv-front, .mini.framed${c}:not(.sq) { ${clear} background-size: 0 0; border-radius: 0; }
    .cv-card.framed${c}.wide:not(.sq) .cv-front, .mini.framed${c}.wide:not(.sq) { background-size: 0 0; }
    .cv-card.framed${c}:not(.sq) .cv-front::before, .mini.framed${c}:not(.sq)::before { content: ""; position: absolute; inset: auto; ${box(f.up, "")} background-image: inherit; background-size: cover; background-position: 50% 0; background-repeat: no-repeat; mix-blend-mode: normal; animation: none; }
    .cv-card.framed${c}.wide:not(.sq) .cv-front::before, .mini.framed${c}.wide:not(.sq)::before { ${box(f.wide, "")} }
    .card-wrap.framed${c} .face.front, .card-wrap.framed${c} .face.front.sw { ${clear} background: transparent; border-radius: 0; }
    ${glow(".coll.framed" + c + ":not(.sq)", 3)} ${glow(".tp-card.framed" + c + ":not(.sq)", 3)} ${glow(".mini.framed" + c + ":not(.sq)", 5)} ${glow(".cv-card.framed" + c + ":not(.sq) .cv-front", 7)} ${glow(".card-wrap.framed" + c + " .face.front", 9)}`;
    return `
    ${on(".coll", "::before")}${on(".tp-card", "::before")}${on(".cv-card", " .cv-front::after")}${on(".mini", "::after")}
    .coll.framed${c}:not(.sq) > img, .tp-card.framed${c}:not(.sq) > img:first-child { position: absolute; ${box(f.up, " !important")} object-fit: cover; object-position: 50% 0; border-radius: 0 0 6px 6px; }
    .coll.framed${c}.wide:not(.sq) > img, .tp-card.framed${c}.wide:not(.sq) > img:first-child { inset: auto; ${box(f.wide, " !important")} }
    .cv-card.framed${c}:not(.sq) .cv-front, .mini.framed${c}:not(.sq) { background-size: ${f.up[2]}% auto; background-position: 50% ${f.up[4]}%; background-repeat: no-repeat; background-color: ${f.color}; }
    .cv-card.framed${c}.wide:not(.sq) .cv-front, .mini.framed${c}.wide:not(.sq) { background-size: ${f.wide[2]}% auto; background-position: 50% ${f.wide[4]}%; }
    /* the pack opening card; a sideways card is laid out on its side first */
    .card-wrap.framed${c} .face.front::after { background: ${pics("")}; }
    .card-wrap.framed${c} .face.front.sw::after { background: ${pics("-sideways")}; }
    ${f.embers ? `.card-wrap.framed${c}.r-legendary .face.front::after { background: ${pics("", true)}; }
    .card-wrap.framed${c}.r-legendary .face.front.sw::after { background: ${pics("-sideways", true)}; }` : ""}
    .card-wrap.framed${c} .face.front .art { flex: none; position: absolute; ${box(f.up, "")} background-position: 50% 0; }
    .card-wrap.framed${c} .face.front.sw .art { ${box(f.wide, "")} }
    ${overCss}
  `;
  };
  const frameCss = FITTED.map(fittedCss).join("");
  const css = document.createElement("style");
  css.textContent = `
    .nav-account button { padding: 9px 16px; border: 1px solid #873b49; border-radius: 20px; background: transparent; color: #873b49; font-family: "DM Sans", sans-serif; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .nav-account .signup-button { background: #873b49; color: white; }
    .nav-account button:hover { background: #a51d29; border-color: #a51d29; color: white; }
    .auth-note { color: var(--text-secondary); font-size: .85rem; text-align: center; margin: 0 auto 18px; max-width: 460px; }
    .auth-note .link-button { display: inline; padding: 0; color: #f5c542; text-decoration: underline; }
    .ptabs { width: 100%; box-sizing: border-box; display: flex; justify-content: space-between; gap: 4px; max-width: 640px; margin: 0 auto 24px; padding: 8px; background: #0e1210; border: 1px solid #1f2a24; border-radius: 22px; box-shadow: 0 8px 24px rgba(0,0,0,.45); }
    .ptab { position: relative; flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 4px 14px; border-radius: 16px; border: 1px solid transparent; color: #8a948e; text-decoration: none; font: 600 .78rem "DM Sans", sans-serif; }
    .ptab:hover { color: #e8ece9; }
    .ptab.active { color: #fff; background: rgba(165,29,41,.22); border-color: rgba(165,29,41,.55); }
    .ptab.active::after { content: ""; position: absolute; left: 50%; bottom: 5px; width: 26px; height: 3px; border-radius: 3px; background: #ff1f3d; transform: translateX(-50%); }
    .ptab svg { display: block; }
    @media (max-width: 600px) { .ptabs { position: fixed; left: 10px; right: 10px; bottom: 10px; width: auto; margin: 0; z-index: 900; border-radius: 20px; padding: 6px; background: rgba(14,18,16,.96); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); } body { padding-bottom: 100px; } .ptab { font-size: .7rem; padding: 10px 2px 13px; } .ptab svg { width: 22px; height: 22px; } }
    .coll { position: relative; width: min(100px, 27vw); aspect-ratio: 5 / 7; border-radius: 8px; border: 2px solid var(--border-color); overflow: visible; background: #050505; padding: 0; cursor: pointer; font: inherit; }
    .coll.wide { aspect-ratio: 7 / 5; }
    .coll.framed .coll-badge, .coll.framed .coll-heart, .coll.framed .coll-back { z-index: 3; }
    .coll.framed.picked::after { z-index: 4; }
    /* sideways cards get the sideways frame, turned to lie flat on the card */
    /* sideways cards use a sideways frame picture that is already lying flat, so it fits the same way the upright one does */
    .coll.framed.wide::before { z-index: 1; content: ""; position: absolute; inset: 0; border-radius: 6px; pointer-events: none; background: url(/images/card-frames/candy-wide.gif) center / 100% 100% no-repeat; }
    /* the image is taken out of the flow so a sideways tile is always exactly 7:5 */
    .coll.wide img { position: absolute; inset: 0; }
    .coll.framed:not(.wide):not(.sq)::before { z-index: 1; content: ""; position: absolute; inset: 0; border-radius: 6px; pointer-events: none; background: url(/images/card-frames/candy.gif) center / 100% 100% no-repeat; }
    .coll.sq { aspect-ratio: 1 / 1; }
    .coll img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 6px; }
    .coll.r-rare { border-color: #4a90e2; }
    .coll.r-legendary { border-color: #f5c542; }
    .coll.r-sticker { border-color: transparent; }
    .coll.r-sticker img { object-fit: contain; }
    .coll.missing { border-color: #333; }
    .coll.missing img { opacity: .18; filter: grayscale(1); }
    .ptab-dot { position: absolute; top: 4px; left: calc(50% + 6px); min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: #f5c542; color: #111; font: 800 .68rem "DM Sans", sans-serif; display: flex; align-items: center; justify-content: center; }
    .coll-heart { position: absolute; top: -7px; right: -7px; width: 22px; height: 22px; border-radius: 50%; background: #fff; color: #e0245e; font-size: .8rem; line-height: 1; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(0,0,0,.6); pointer-events: none; z-index: 2; }
    .cv-actions { margin-top: 14px; display: flex; flex-wrap: wrap; gap: 8px; }
    .cv-actions:empty { display: none; }
    .cv-act { background: #1b1b1b; color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 999px; padding: 8px 16px; font: 700 .8rem "DM Sans", sans-serif; cursor: pointer; }
    .cv-act:hover { background: var(--red-primary); border-color: var(--red-primary); }
    @media (max-width: 600px) { .cv-actions { justify-content: center; } }
    .cv-wish { display: inline-flex; align-items: center; gap: 6px; }
    .coll-heart svg { display: block; }
    .cv-fav { display: inline-flex; align-items: center; gap: 6px; }
    .cv-fav.on { background: #f5c542; border-color: #f5c542; color: #111; }
    .cv-owner span.cv-locked { color: #f5c542; }
    .cv-wish.on { background: #e0245e; border-color: #e0245e; color: #fff; }
    .coll-badge { position: absolute; right: -7px; bottom: -7px; min-width: 26px; height: 26px; padding: 0 6px; border-radius: 13px; background: #fff; color: #111; font: 800 .75rem "DM Sans", sans-serif; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(0,0,0,.6); }

    .cv { position: fixed; inset: 0; z-index: 2000; background: rgba(0,0,0,.88); overflow-y: auto; display: flex; padding: 16px 12px; }
    .cv[hidden] { display: none; }
    .cv-panel { position: relative; margin: auto; width: 100%; max-width: 760px; background: #111; border: 1px solid var(--border-color); border-radius: 16px; padding: 38px 20px 24px; display: flex; flex-wrap: wrap; gap: 26px; justify-content: center; align-items: center; }
    .cv-close { position: absolute; top: 6px; right: 12px; background: none; border: none; color: var(--text-secondary); font-size: 2rem; cursor: pointer; padding: 6px 10px; line-height: 1; }
    .cv-stage { text-align: center; }
    .cv-card { width: min(250px, 62vw); aspect-ratio: 5 / 7; perspective: 1200px; cursor: pointer; margin: 0 auto; -webkit-tap-highlight-color: transparent; }
    .cv-card.wide { width: min(350px, 82vw); aspect-ratio: 7 / 5; }
    .cv-card.sq { width: min(300px, 76vw); aspect-ratio: 1 / 1; }
    .cv-inner { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; transition: transform .6s; }
    .cv-card.flipped .cv-inner { transform: rotateY(180deg); }
    .cv-face { position: absolute; inset: 0; border-radius: 14px; backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; border: 2px solid var(--border-color); background: #050505 center / cover no-repeat; }
    .cv-card.r-rare .cv-face { border-color: #4a90e2; }
    .cv-card.r-sticker .cv-face { border: 0; background-color: transparent; box-shadow: none; filter: drop-shadow(0 0 2px rgba(255,255,255,.55)) drop-shadow(0 8px 14px rgba(0,0,0,.7)); }
    .cv-card.r-legendary .cv-face { border-color: #f5c542; box-shadow: 0 0 22px rgba(245,197,66,.35); }
    .cv-back { transform: rotateY(180deg); background: #1a0b0d; border: 0; }
    /* framed version of a rare/legendary card: the frame sits on top, the card's rounded corners clip it */
    .cv-card.framed .cv-front::after {
      content: ""; position: absolute; inset: 0; z-index: 5; pointer-events: none;
      background: url(/images/card-frames/candy.gif) center / 100% 100% no-repeat;
    }
    .cv-card.framed.wide .cv-front::after { background-image: url(/images/card-frames/candy-wide.gif); }

    .cv-backart { position: absolute; left: 50%; top: 50%; width: 100%; height: 100%; transform: translate(-50%, -50%); background: center / cover no-repeat; }
    .cv-card.wide .cv-backart { width: 71.4286%; height: 140%; transform: translate(-50%, -50%) rotate(90deg); }
    .cv-side { position: fixed; top: 50%; transform: translateY(-50%); z-index: 2; width: 46px; height: 64px; border: 1px solid var(--border-color); background: rgba(20,20,20,.85); color: #fff; font-size: 1.3rem; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .cv-sprev { left: 0; border-radius: 0 14px 14px 0; border-left: 0; }
    .cv-snext { right: 0; border-radius: 14px 0 0 14px; border-right: 0; }
    .cv-side:hover:not(:disabled) { background: var(--red-primary); border-color: var(--red-primary); }
    .cv-side:disabled { opacity: .25; cursor: default; }
    @media (max-width: 600px) {
      .site-header { display: none; }
      html.pm-out .site-header { display: block; }
      .cv { padding: 8px 6px; }
      .cv-panel { padding: 30px 12px 12px; gap: 8px; flex-direction: column; flex-wrap: nowrap; }
      .cv-panel.is-wide { padding-top: 76px; }
      .cv-hint { display: none; }
      .cv-nav { margin-top: 10px; gap: 10px; }
      .cv-arrow { width: 38px; height: 38px; }
      .cv-owned-title { margin-top: 10px; margin-bottom: 4px; }
      .cv-owners { max-height: 92px; }
      .cv-card { width: min(250px, 62vw, max(150px, calc((100vh - 470px) * .714))); width: min(250px, 62vw, max(120px, calc((100dvh - 470px) * .714))); }
      .cv-card.wide { width: min(350px, 82vw, max(170px, calc((100dvh - 470px) * 1.4))); }
      .cv-card.sq { width: min(300px, 76vw, max(130px, calc(100dvh - 470px))); }
      .cv-name { font-size: 1.3rem; }
      .cv-you { margin-top: 8px; }
      .cv-side { width: 34px; height: 54px; }
    }
    .cv-hint { color: var(--text-secondary); font-size: .8rem; margin-bottom: 14px; }
    .cv-nav { display: flex; align-items: center; justify-content: center; gap: 16px; margin-top: 16px; }
    .cv-arrow { width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--border-color); background: #1b1b1b; color: var(--text-primary); font-size: 1.2rem; cursor: pointer; }
    .cv-arrow:hover { background: var(--red-primary); border-color: var(--red-primary); }
    .cv-ver { color: var(--text-secondary); font-size: .8rem; min-width: 96px; }
    .cv-info { flex: 1 1 220px; min-width: 200px; text-align: left; }
    .cv-name { font-family: "Playfair Display", serif; font-size: 1.6rem; line-height: 1.2; }
    .cv-rarity { margin-top: 6px; font-size: .75rem; letter-spacing: .18em; text-transform: uppercase; font-weight: 700; color: var(--text-secondary); }
    .cv-rarity.r-rare { color: #6aa9ee; }
    .cv-rarity.r-legendary { color: #f5c542; }
    .cv-rarity.r-sticker { color: #b57bff; }
    .cv-rarity.r-lyrics { color: #4cc3ff; }
    .cv-you { margin-top: 14px; font-weight: 600; }
    .cv-owned-title { margin-top: 20px; font-size: .75rem; letter-spacing: .16em; text-transform: uppercase; color: var(--text-secondary); font-weight: 700; margin-bottom: 8px; }
    .cv-owners { display: flex; flex-direction: column; gap: 8px; max-height: 240px; overflow-y: auto; }
    .cv-pager { display: flex; align-items: center; justify-content: center; gap: 14px; color: var(--text-secondary); font-size: .85rem; }
    .cv-pg { background: #151515; color: var(--text-primary); border: 1px solid var(--border-color); border-radius: 999px; width: 38px; height: 32px; cursor: pointer; }
    .cv-pg:disabled { opacity: .3; cursor: default; }
    .cv-owner { color: var(--text-primary); text-decoration: none; font-weight: 600; }
    .cv-owner:hover { color: #f5c542; }
    .cv-owner span, .cv-none { color: var(--text-secondary); font-weight: 500; }
    @media (max-width: 600px) { .cv-info { text-align: center; } .cv-owners { align-items: center; } }
  ` + frameCss;
  document.head.appendChild(css);

  ready();

  /* ---------- "under construction": only the admin sees the packs pages ---------- */
  const CONSTRUCTION_MODE = false;          // set to false to open the packs to everyone
  const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
  // members (by username) who can get past the construction screen too. Add names between the quotes, e.g. ["someuser", "another"]
  const ALLOWED_USERNAMES = ["domhoward", "matthewbellamy", "chriswolstenholme"];
  if (CONSTRUCTION_MODE) {
    const veil = document.createElement("style");
    veil.textContent = "main.packs-page { visibility: hidden; }";
    document.head.appendChild(veil);
    let note = null, box = null;
    const decide = isAdmin => {
      if (isAdmin) { veil.remove(); note?.remove(); box?.remove(); return; }
      if (!note) {
        note = document.createElement("style");
        note.textContent = `
          main.packs-page > *:not(.pm-uc) { display: none !important; }
          .pm-uc { text-align: center; max-width: 460px; margin: 60px auto; font-family: "DM Sans", sans-serif; color: var(--text-primary); }
          .pm-uc h1 { font-family: "Playfair Display", serif; font-size: 2.2rem; margin-bottom: 12px; }
          .pm-uc p { color: var(--text-secondary); line-height: 1.6; }
          .pm-uc small { display: block; margin-top: 18px; color: var(--text-secondary); opacity: .7; }`;
        document.head.appendChild(note);
        box = document.createElement("section");
        box.className = "pm-uc";
        box.innerHTML = `<h1>Under construction</h1><p>The Muse card packs are being worked on and will be back soon. Check back later!</p>${clerk && clerk.isSignedIn ? "" : "<small>Admin? Log in with the button at the top.</small>"}`;
        const main = document.querySelector("main.packs-page");
        if (main) main.appendChild(box);
      }
      veil.remove();
    };
    let adminSeen = false;
    const check = () => {
      const names = [myUsername, clerk && clerk.user && clerk.user.username].filter(Boolean).map(n => String(n).toLowerCase());
      const allowed = ALLOWED_USERNAMES.some(n => names.includes(String(n).toLowerCase()));
      if (clerk && clerk.isSignedIn && clerk.user && (clerk.user.id === ADMIN_USER_ID || allowed)) { adminSeen = true; decide(true); }
      else if (!adminSeen) decide(false);
    };
    gateRecheck = check;
    ready().then(() => { check(); if (clerk && clerk.addListener) clerk.addListener(check); });
    setTimeout(() => { if (!adminSeen) decide(false); }, 10000);   // never leave the page blank if sign-in can't load
  }

  const versionOwned = (p, rel, back) => { const i = versionsOf(p, rel).indexOf(back || null); return i >= 0 && versionCount(p, rel, i) > 0; };

  return { onUpdate, refresh, isSignedIn: () => signedIn, token, me: () => myUsername, versionsOf, baseVersionsOf, hasFramed, FRAME_IDS, isOwner, albumFrames, frameBacks, frameBackNo, isFrame, frameIn, frameName, frameCls, frameOwned, rollFrame, preferFramed, canSpare, versionCount, versionOwned, wishedRels, keyOf, esc, fileUrl, cardName, rarityOf, allCards, totalCards, ready, addPull, countOf, ownedCount, masterTotal, masterOwned, renderAuthNote, renderGrid, viewCard, hasExtra, addOpened, openedCount, binderOn, paintHearts, isWished, toggleWish, loadWish, scrollTabTo, updateTabDot, navFrom, FAV_BINDER, isFav, favorites, toggleFav, arrangeFavs, lookOf, saveLook, canGive, framable, ultimateTotal, ultimateOwned, framedHeld };
})();

/* shows member avatar frames */
if (!window.__museFrames && !document.querySelector('script[src*="frames.js"]')) { const fs = document.createElement("script"); fs.src = "/frames.js?v=2"; document.head.appendChild(fs); }
