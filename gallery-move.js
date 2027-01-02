/* Lets admins move gallery photos to another album, and say who uploaded the ones in Misc Photos, on a computer only (gallery.html and photo.html).
   The site owner can also move photos on a phone or tablet.
   The server checks every move itself (functions/api/admin-gallery.js). Needs site-admin.js and magazine-credits.js. */
const GalleryMove = (() => {
  const OWNER_ID = "user_3MzsFe86YaSXpB6clbILTEBWz7l";
  const css = `
    .gm-admin { display: none; }
    @media (min-width: 901px) and (hover: hover) and (pointer: fine) { .gm-admin { display: inline-flex; } .gm-bar.gm-admin { display: flex; } .gm-bar[hidden], .gm-admin[hidden] { display: none; } }
    html.gm-owner .gm-move { display: inline-flex; }
    html.gm-owner .gm-bar.gm-move { display: flex; }
    html.gm-owner .gm-move[hidden] { display: none; }
    @media (max-width: 900px), (hover: none), (pointer: coarse) {
      html.gm-owner .gm-bar { left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom)); transform: none; flex-wrap: wrap; justify-content: center; gap: 10px; padding: 14px; border-radius: 20px; }
      .gm-bar > span { flex: 1 0 100%; text-align: center; }
      .gm-bar .gm-btn { flex: 1 1 auto; justify-content: center; min-height: 44px; }
      .gm-in { padding: 18px; }
      .gm-list button { padding: 13px 12px; }
      .gm-row .gm-btn { flex: 1; justify-content: center; min-height: 46px; }
    }
    .gm-btn { align-items: center; gap: 8px; padding: 10px 18px; border-radius: 999px; border: 1px solid rgba(255,255,255,.25); background: transparent; color: #fff; font: 600 14px/1.2 "DM Sans", sans-serif; cursor: pointer; }
    .gm-btn:hover { border-color: #e63946; }
    .gm-btn.main { background: #e63946; border-color: #e63946; }
    .gm-btn:disabled { opacity: .45; cursor: default; }
    .gm-bar { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 900; align-items: center; gap: 12px; padding: 12px 14px 12px 22px; border-radius: 999px; background: #161616; border: 1px solid rgba(255,255,255,.18); box-shadow: 0 14px 40px rgba(0,0,0,.6); color: #fff; font: 500 15px/1.3 "DM Sans", sans-serif; }
    .gm-bar .gm-btn { display: inline-flex; }
    .gm-picking .gallery-photo { cursor: pointer; position: relative; }
    .gm-picking .gallery-photo::after { content: ""; position: absolute; top: 12px; right: 12px; width: 26px; height: 26px; border-radius: 50%; border: 2px solid #fff; background: rgba(0,0,0,.55); box-sizing: border-box; display: grid; place-items: center; font: 700 15px/1 sans-serif; color: #fff; }
    .gm-picking .gallery-photo.gm-on { outline: 3px solid #e63946; outline-offset: -3px; }
    .gm-picking .gallery-photo.gm-on::after { content: "✓"; background: #e63946; border-color: #e63946; }
    .gm-dialog { width: min(560px, calc(100vw - 40px)); max-height: 82vh; margin: auto; padding: 0; border: 1px solid rgba(255,255,255,.18); border-radius: 18px; background: #121212; color: #fff; font-family: "DM Sans", sans-serif; }
    .gm-dialog::backdrop { background: rgba(0,0,0,.7); }
    .gm-in { display: flex; flex-direction: column; gap: 14px; padding: 24px; max-height: 82vh; box-sizing: border-box; }
    .gm-in h2 { margin: 0; font: 700 24px/1.2 "Playfair Display", serif; }
    .gm-in input { padding: 12px 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,.2); background: #1c1c1c; color: #fff; font: 400 16px/1.3 "DM Sans", sans-serif; }
    .gm-list { flex: none; height: min(360px, 45vh); overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
    .gm-list button { text-align: left; padding: 10px 12px; border: 1px solid transparent; border-radius: 10px; background: none; color: #fff; font: 500 15px/1.35 "DM Sans", sans-serif; cursor: pointer; }
    .gm-list button small { display: block; color: #a5a5a5; font-size: 13px; }
    .gm-list button:hover { background: #1e1e1e; }
    .gm-list button[aria-pressed="true"] { background: rgba(230,57,70,.18); border-color: #e63946; }
    .gm-list p, .gm-note { margin: 0; color: #a5a5a5; font-size: 14px; }
    .gm-note.bad { color: #ff8b94; }
    .gm-row { display: flex; justify-content: flex-end; gap: 10px; }
    .gm-row .gm-btn { display: inline-flex; }
    .gm-in .credits { display: grid; gap: 14px; overflow-y: auto; }
    .gm-in .credit-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 46px; align-items: end; gap: 10px 12px; }
    .gm-in .credit-row label { display: grid; gap: 6px; min-width: 0; margin: 0; color: #a5a5a5; font-size: 13px; }
    .gm-in .credit-row label[hidden] { display: none; }
    .gm-in .credit-url { grid-column: 1 / -1; }
    .gm-in .credit-row input, .gm-in .credit-row select { width: 100%; height: 46px; margin: 0; padding: 0 12px; box-sizing: border-box; border: 1px solid rgba(255,255,255,.2); border-radius: 10px; background: #1c1c1c; color: #fff; font: 400 15px/1.3 "DM Sans", sans-serif; }
    .gm-in .credit-remove { height: 46px; border: 1px solid rgba(255,255,255,.2); border-radius: 10px; background: none; color: #a5a5a5; font-size: 22px; line-height: 1; cursor: pointer; }
    .gm-in .credit-add { justify-self: start; padding: 7px 16px; border: 1px solid rgba(255,255,255,.2); border-radius: 999px; background: none; color: #fff; font: 600 13px "DM Sans", sans-serif; cursor: pointer; }
    .gm-btn[hidden] { display: none !important; }`;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const button = (text, cls = "") => { const b = el("button", "gm-btn " + cls, text); b.type = "button"; return b; };
  const count = n => n + (n === 1 ? " photo" : " photos");

  // calls back once the signed-in member turns out to be an admin; nothing is added to the page for anyone else
  function whenAdmin(ready) {
    let tries = 0;
    const timer = setInterval(async () => {
      const clerk = window.Clerk;
      if (++tries > 60) return clearInterval(timer);
      if (!clerk?.loaded || !clerk.user) return;
      clearInterval(timer);
      if (!await checkAdmin(clerk)) return;
      if (clerk.user.id === OWNER_ID) document.documentElement.classList.add("gm-owner");
      ready();
    }, 500);
  }

  async function send(body) {
    const token = await window.Clerk?.session?.getToken();
    const response = await fetch("/api/admin-gallery", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "That could not be saved. Please try again.");
    return data;
  }

  // the same as fetch, but as the signed-in member: admins also get the albums nobody else sees
  async function load(url) {
    const token = await window.Clerk?.session?.getToken();
    const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!response.ok) throw new Error("The gallery could not be loaded.");
    return response.json();
  }

  const move = (ids, albumId) => send({ photo_ids: ids, collection_id: albumId });

  // every album photos can go in, with the albums it sits in
  function places(collections) {
    const byId = new Map(collections.map(c => [Number(c.id), c]));
    const parents = new Set(collections.filter(c => c.parent_id != null).map(c => Number(c.parent_id)));
    return collections.filter(c => !parents.has(Number(c.id)) && !(c.parent_id == null && /^(photoshoots|misc photos)$/i.test(String(c.title).trim()))).map(c => {
      const path = [];
      let node = c, guard = 0;
      while (node && guard++ < 10) { path.unshift(String(node.title).trim()); node = node.parent_id == null ? null : byId.get(Number(node.parent_id)); }
      if (path.length && !/^(photoshoots|misc photos)$/i.test(path[0])) path.unshift("Replica Muse.mu Gallery");
      return { id: Number(c.id), title: path[path.length - 1], within: path.slice(0, -1).join(" › "), text: path.join(" ").toLowerCase() };
    });
  }

  // opens the album picker; gives the chosen album after the move is saved, or null when closed
  function pick(ids, fromId, collections) {
    return new Promise(resolve => {
      const all = places(collections).filter(p => p.id !== Number(fromId));
      const dialog = el("dialog", "gm-dialog"), box = el("div", "gm-in"), search = el("input"), list = el("div", "gm-list");
      const note = el("p", "gm-note"), row = el("div", "gm-row"), cancel = button("Cancel"), go = button("Move", "main");
      let chosen = null, done = null;
      search.type = "search"; search.placeholder = "Search albums, like: dom absolution"; search.setAttribute("aria-label", "Search albums");
      go.disabled = true;

      const draw = () => {
        const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
        const found = all.filter(p => words.every(w => p.text.includes(w)));
        list.replaceChildren(...found.map(p => {
          const b = el("button", "", p.title);
          b.type = "button";
          b.append(el("small", "", p.within));
          b.setAttribute("aria-pressed", String(chosen === p));
          b.addEventListener("click", () => {
            chosen = p; go.disabled = false; note.className = "gm-note"; note.textContent = `Moving to ${p.within ? p.within + " › " : ""}${p.title}`;
            list.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
          });
          return b;
        }));
        if (!found.length) list.append(el("p", "", "No albums match that."));
      };

      search.addEventListener("input", draw);
      cancel.addEventListener("click", () => dialog.close());
      go.addEventListener("click", async () => {
        go.disabled = true; go.textContent = "Moving...";
        try { await move(ids, chosen.id); done = chosen; dialog.close(); }
        catch (error) { note.className = "gm-note bad"; note.textContent = error.message; go.disabled = false; go.textContent = "Move"; }
      });
      dialog.addEventListener("close", () => { dialog.remove(); resolve(done); });
      row.append(cancel, go);
      box.append(el("h2", "", `Move ${count(ids.length)}`), search, list, note, row);
      dialog.append(box);
      document.body.append(dialog);
      draw();
      dialog.showModal();
      search.focus();
    });
  }

  // asks who uploaded the photos; gives the saved credits, or null when closed
  function credit(ids, saved) {
    return new Promise(resolve => {
      const dialog = el("dialog", "gm-dialog"), box = el("div", "gm-in"), fields = el("div"), note = el("p", "gm-note");
      const row = el("div", "gm-row"), cancel = button("Cancel"), go = button("Save", "main");
      let done = null;
      fields.innerHTML = creditFields("upload_credit", "Uploaded by", saved);
      fields.querySelector(".credit-add").textContent = "+ Add another person";
      note.textContent = ids.length > 1 ? "This replaces the credit on every photo you picked." : "";
      cancel.addEventListener("click", () => dialog.close());
      go.addEventListener("click", async () => {
        go.disabled = true; go.textContent = "Saving...";
        try { done = (await send({ photo_ids: ids, ...readCredits(box) })).upload_credit; dialog.close(); }
        catch (error) { note.className = "gm-note bad"; note.textContent = error.message; go.disabled = false; go.textContent = "Save"; }
      });
      dialog.addEventListener("close", () => { dialog.remove(); resolve(done); });
      row.append(cancel, go);
      box.append(el("h2", "", `Upload credit for ${count(ids.length)}`), fields, note, row);
      dialog.append(box);
      document.body.append(dialog);
      dialog.showModal();
      fields.querySelector("input").focus();
    });
  }

  return { load, whenAdmin, pick, credit, move, button, el, count };
})();
