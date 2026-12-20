/* Shared code for the card packs pages (opening page and binder). */
const PM = (() => {
  const LOCAL_KEY = "museCardPacksOwned";
  let clerk = null, signedIn = false, counts = {};

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fileUrl = (p, rel) => "/packs/" + [p.id, ...rel.split("/")].map(encodeURIComponent).join("/");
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

  async function post(packId, cards) {
    const t = await token();
    if (!t) throw new Error("no token");
    const r = await fetch("/api/card-packs", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + t },
      body: JSON.stringify({ pack: packId, cards })
    });
    if (!r.ok) throw new Error("save failed");
  }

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
        if (data.success) { counts = data.counts || {}; return; }
      } catch (e) { /* fall through to local */ }
      signedIn = false;
    }
    counts = readLocal();
  }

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
    if (data.success) { counts = data.counts || {}; listeners.forEach(fn => { try { fn(); } catch (e) {} });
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
    await loadCounts();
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

  function addPull(packId, rel) {
    (counts[packId] = counts[packId] || {})[rel] = (counts[packId][rel] || 0) + 1;
    if (signedIn) {
      post(packId, { [rel]: 1 }).catch(() => {});
    } else {
      const local = readLocal();
      (local[packId] = local[packId] || {})[rel] = (local[packId][rel] || 0) + 1;
      writeLocal(local);
    }
  }

  // how many packs have been opened (stored as a hidden entry next to the cards)
  const OPENED = "~opened";
  function addOpened(packId) { addPull(packId, OPENED); }
  const openedCount = p => (counts[p.id] || {})[OPENED] || 0;

  // a "version" of a card is the card plus one of the pack's backs
  const keyOf = (rel, back) => back ? rel + "||" + back : rel;
  const versions = p => (p.backs && p.backs.length ? p.backs : [null]);
  // a sticker card has just one version: its own back. Every other card has one version per pack back.
  const versionsOf = (p, rel) => (rarityOf(rel) === "sticker" || rarityOf(rel) === "lyrics") ? [(p.stickerBacks && p.stickerBacks[rel]) || null] : versions(p);
  function versionCount(p, rel, i) {
    const mine = counts[p.id] || {};
    const back = versionsOf(p, rel)[i];
    let n = mine[keyOf(rel, back)] || 0;
    if (i === 0 && back) n += mine[rel] || 0;   // cards collected before backs were tracked
    return n;
  }
  const countOf = (p, rel) => versionsOf(p, rel).reduce((n, b, i) => n + versionCount(p, rel, i), 0);
  const ownedCount = p => allCards(p).filter(rel => countOf(p, rel) > 0).length;
  // master set = every card in every version (back)
  const masterTotal = p => allCards(p).reduce((n, rel) => n + versionsOf(p, rel).length, 0);
  const masterOwned = p => allCards(p).reduce((n, rel) => n + versionsOf(p, rel).filter((b, i) => versionCount(p, rel, i) > 0).length, 0);

  function renderAuthNote(el) {
    if (signedIn || !clerk) { el.innerHTML = ""; return; }
    el.innerHTML = `<p class="auth-note">Your cards are saved on this device only. <button type="button" class="link-button" id="signInBtn">Sign in</button> to keep them on your account and show up on other members' lists.</p>`;
    el.querySelector("#signInBtn").addEventListener("click", () => clerk.openSignIn());
  }

  /* ---------- the grid of cards (popup + binder) ---------- */
  function renderGrid(el, p) {
    el.innerHTML = allCards(p).map(rel => {
      const n = countOf(p, rel);
      return `<button type="button" class="coll r-${richRarity(rel)}${n ? "" : " missing"}" data-rel="${esc(rel)}" aria-label="${esc(cardName(rel, p))}">
        <img loading="lazy" alt="" src="${esc(fileUrl(p, rel))}">
        ${n > 1 ? `<span class="coll-badge">x${n}</span>` : ""}
      </button>`;
    }).join("");
    el.querySelectorAll(".coll").forEach(btn => {
      const img = btn.querySelector("img");
      const check = () => { if (img.naturalWidth > img.naturalHeight * 1.05) btn.classList.add("wide"); else if (Math.abs(img.naturalWidth - img.naturalHeight) <= img.naturalHeight * 0.05) btn.classList.add("sq"); };
      if (img.complete) check(); else img.addEventListener("load", check);
      btn.addEventListener("click", () => viewCard(p, btn.dataset.rel));
    });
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

  function stepVersion(d) {
    const n = versionsOf(vp, vrel).length;
    vi = (vi + d + n) % n;
    showVersion();
  }

  async function showVersion() {
    const p = vp, rel = vrel, back = versionsOf(p, rel)[vi];
    const my = ++vtoken;
    const card = viewer.querySelector("#cvCard");
    viewer.querySelector(".cv-backart").style.backgroundImage = back ? `url('${fileUrl(p, back)}')` : "";
    const total = versionsOf(p, rel).length;
    viewer.querySelector("#cvNav").style.visibility = total > 1 ? "visible" : "hidden";
    viewer.querySelector("#cvVer").textContent = total > 1 ? `Version ${vi + 1} of ${total}` : "";
    const n = versionCount(p, rel, vi);
    viewer.querySelector(".cv-you").textContent = n ? (n > 1 ? `You own ${n} of this version` : "You own this version") : "You don't own this version yet";
    const actions = viewer.querySelector(".cv-actions");
    actions.innerHTML = "";
    if (signedIn && window.PMTrade && n > 1) {
      const g = document.createElement("button");
      g.type = "button"; g.className = "cv-act"; g.textContent = "Gift a copy";
      g.addEventListener("click", () => PMTrade.gift(p, rel, back));
      actions.appendChild(g);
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
      const PER = 3;
      let page = 0;
      const row = (o, k) => {
        const canTrade = signedIn && window.PMTrade && o.count > 1 && o.username !== myUsername;
        return `<div class="cv-ownrow"><a class="cv-owner" href="/user.html?username=${encodeURIComponent(o.username)}">${esc(o.display_name || o.username)}${o.count > 1 ? ` <span>x${o.count}</span>` : ""}</a>${canTrade ? `<button type="button" class="cv-trade" data-k="${k}">Offer trade</button>` : ""}</div>`;
      };
      const wire = () => {
        owners.querySelectorAll(".cv-trade").forEach(btn => btn.addEventListener("click", () => {
          const o = list[+btn.dataset.k];
          PMTrade.propose(p, rel, back, o.username, o.display_name);
        }));
        owners.querySelectorAll(".cv-pg").forEach(b => b.addEventListener("click", () => { page += +b.dataset.d; draw(); }));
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
    } catch (e) {
      if (my === vtoken) owners.innerHTML = `<span class="cv-none">Couldn't load the list</span>`;
    }
  }

  async function viewCard(p, rel) {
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
    card.className = "cv-card r-" + rarityOf(rel) + (wide ? " wide" : "") + (sq ? " sq" : "");
    viewer.querySelector(".cv-front").style.backgroundImage = `url('${src}')`;
    viewer.querySelector(".cv-name").textContent = cardName(rel, p);
    const r = rarityOf(rel);
    const rEl = viewer.querySelector(".cv-rarity");
    rEl.textContent = r;
    rEl.className = "cv-rarity r-" + r;
    viewer.hidden = false;
    document.body.style.overflow = "hidden";
    viewer.scrollTop = 0;
    showVersion();
  }

  /* ---------- styles for the pieces above ---------- */
  const css = document.createElement("style");
  css.textContent = `
    .nav-account button { padding: 9px 16px; border: 1px solid #873b49; border-radius: 20px; background: transparent; color: #873b49; font-family: "DM Sans", sans-serif; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .nav-account .signup-button { background: #873b49; color: white; }
    .nav-account button:hover { background: #a51d29; border-color: #a51d29; color: white; }
    .auth-note { color: var(--text-secondary); font-size: .85rem; text-align: center; margin: 0 auto 18px; max-width: 460px; }
    .auth-note .link-button { display: inline; padding: 0; color: #f5c542; text-decoration: underline; }
    .coll { position: relative; width: min(100px, 27vw); aspect-ratio: 5 / 7; border-radius: 8px; border: 2px solid var(--border-color); overflow: visible; background: #050505; padding: 0; cursor: pointer; font: inherit; }
    .coll.wide { aspect-ratio: 7 / 5; }
    .coll.sq { aspect-ratio: 1 / 1; }
    .coll img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 6px; }
    .coll.r-rare { border-color: #4a90e2; }
    .coll.r-legendary { border-color: #f5c542; }
    .coll.r-sticker { border-color: transparent; }
    .coll.r-sticker img { object-fit: contain; }
    .coll.missing { border-color: #333; }
    .coll.missing img { opacity: .18; filter: grayscale(1); }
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
    .cv-backart { position: absolute; left: 50%; top: 50%; width: 100%; height: 100%; transform: translate(-50%, -50%); background: center / cover no-repeat; }
    .cv-card.wide .cv-backart { width: 71.4286%; height: 140%; transform: translate(-50%, -50%) rotate(90deg); }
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
  `;
  document.head.appendChild(css);

  ready();

  /* ---------- "under construction": only the admin sees the packs pages ---------- */
  const CONSTRUCTION_MODE = true;          // set to false to open the packs to everyone
  const ADMIN_USER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
  // members (by username) who can get past the construction screen too. Add names between the quotes, e.g. ["someuser", "another"]
  const ALLOWED_USERNAMES = ["domhoward", "matthewbellamy"];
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

  return { onUpdate, refresh, isSignedIn: () => signedIn, token, me: () => myUsername, versionsOf, versionCount, versionOwned, keyOf, esc, fileUrl, cardName, rarityOf, allCards, totalCards, ready, addPull, countOf, ownedCount, masterTotal, masterOwned, renderAuthNote, renderGrid, viewCard, addOpened, openedCount };
})();
