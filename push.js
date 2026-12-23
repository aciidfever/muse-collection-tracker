/* Muse Archive notifications: registers the service worker on every page and gives MusePush.mount(el) a
   "Turn on notifications" button. Works for people who added the site to their Home Screen (and in desktop/Android browsers). */
const MusePush = (() => {
  const KEY = "BJSI7fc9kD37scZmoWeIf6912wfkUzMbW2bStU7wj4zKxjZzWtv0JKx4aIHsD8y_q_Wqr7L659e5YQvuqM-E_e8";
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const ua = navigator.userAgent || "";
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

  // opening the app clears the red number and the waiting notifications
  const clearBadge = async () => {
    try { if (navigator.clearAppBadge) await navigator.clearAppBadge(); } catch (e) {}
    try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) (await reg.getNotifications()).forEach(n => n.close()); } catch (e) {}
  };
  clearBadge();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") clearBadge(); });

  const toBytes = b64 => { const p = "=".repeat((4 - b64.length % 4) % 4); const s = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, c => c.charCodeAt(0)); };
  async function api(method, body, qs) {
    const token = window.Clerk && Clerk.session ? await Clerk.session.getToken() : null;
    if (!token) throw new Error("Please sign in first.");
    const res = await fetch("/api/push" + (qs || ""), { method, headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }
  const currentSub = async () => { const reg = await navigator.serviceWorker.ready; return reg.pushManager.getSubscription(); };

  async function mount(el) {
    if (!el) return;
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const box = (msg, buttons = "") => { el.innerHTML = `<div class="mp-box"><b>Notifications</b><p>${msg}</p>${buttons}</div>`; };
    if (!document.getElementById("mpStyle")) {
      const st = document.createElement("style"); st.id = "mpStyle";
      st.textContent = ".mp-box{max-width:420px;margin:14px auto 0;padding:12px 16px;border:1px solid var(--border-color,#2a2a2a);border-radius:12px;text-align:center;font-size:.85rem;color:var(--text-secondary,#aaa)}.mp-box b{display:block;color:var(--text-primary,#fff);margin-bottom:4px}.mp-box p{margin:0 0 10px}.mp-box button{margin:0 4px}";
      document.head.appendChild(st);
    }
    if (!supported) {
      box(isIOS && !standalone
        ? "To get notifications on iPhone or iPad, add Muse Archive to your Home Screen first (tap Share, then Add to Home Screen). Open it from there and come back to this page."
        : "This browser doesn't support notifications.");
      return;
    }
    let sub = null;
    try { sub = await currentSub(); } catch (e) {}
    let on = false, configured = true;
    try { const d = await api("GET", null, sub ? "?endpoint=" + encodeURIComponent(sub.endpoint) : ""); on = !!(sub && d.subscribed); configured = d.configured !== false; } catch (e) {}
    if (!configured) { box("Notifications aren't switched on for the site yet. Check back soon!"); return; }
    if (Notification.permission === "denied") { box("Notifications are blocked for Muse Archive. Turn them on in your phone or browser settings, then come back here."); return; }
    if (on) {
      box("On. You'll hear about gifts, trades, new followers and comments.", `<button type="button" class="pack-button ghost small" id="mpOff">Turn off</button>`);
      el.querySelector("#mpOff").onclick = async () => { try { const s = await currentSub(); if (s) { await api("POST", { action: "unsubscribe", endpoint: s.endpoint }); await s.unsubscribe(); } } catch (err) { alert(err.message); } mount(el); };
      return;
    }
    box("Get a notification when someone gifts you a card, sends a trade offer, follows you or comments on your profile.", `<button type="button" class="pack-button small" id="mpOn">Turn on notifications</button>`);
    el.querySelector("#mpOn").onclick = async e => {
      e.target.disabled = true;
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") { mount(el); return; }
        const reg = await navigator.serviceWorker.ready;
        const s = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(KEY) });
        await api("POST", { action: "subscribe", subscription: s.toJSON() });
      } catch (err) { alert(err.message || "Could not turn on notifications."); }
      mount(el);
    };
  }
  // Home page: when a signed-in person hasn't turned notifications on yet, show a small banner at the bottom
  async function promptBanner() {
    try { if (localStorage.getItem("mpDismissed") > Date.now() - 3 * 86400000) return; } catch (e) {}
    // phone or tablet in a normal browser tab: explain that notifications need the Home Screen app
    const mobile = isIOS || /android/i.test(ua);
    if (!mobile) return; // no popup on desktop
    const needInstall = !standalone;
    if (!needInstall) {
      for (let i = 0; i < 40 && !(window.Clerk && Clerk.session); i++) await new Promise(r => setTimeout(r, 300));
      if (!(window.Clerk && Clerk.session)) return;
      if (!supported) return;
      if (Notification.permission === "denied") return;
      try { const sub = await currentSub(); if (sub) { const d = await api("GET", null, "?endpoint=" + encodeURIComponent(sub.endpoint)); if (d.subscribed) return; } } catch (e) {}
    }
    if (!document.getElementById("mpPopStyle")) {
      const st = document.createElement("style"); st.id = "mpPopStyle";
      st.textContent = "#mpPop{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.78);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}"
        + "#mpCard{width:100%;max-width:360px;padding:30px 24px 20px;background:linear-gradient(180deg,#161616,#0b0b0b);border:1px solid #A51D29;border-radius:20px;box-shadow:0 20px 60px rgba(165,29,41,.35);text-align:center;color:#fff;font-family:inherit}"
        + "#mpBell{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;background:rgba(165,29,41,.2);border:1px solid #A51D29;display:flex;align-items:center;justify-content:center}"
        + "#mpBell svg{width:30px;height:30px;stroke:#E33B48;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}"
        + "#mpCard h2{margin:0 0 8px;font-family:'Playfair Display',serif;font-size:24px}"
        + "#mpCard .mp-box{margin:0;padding:0;border:0;font-size:15px;line-height:1.45;color:#bbb}#mpCard .mp-box b{display:none}#mpCard .mp-box p{margin:0 0 18px}"
        + "#mpCard .mp-box button{display:block;width:100%;margin:0 0 8px;padding:14px;border:0;border-radius:12px;background:#A51D29;color:#fff;font:inherit;font-weight:600;font-size:16px;cursor:pointer}"
        + "#mpCard .mp-box button.ghost{background:#222;font-weight:500}";
      document.head.appendChild(st);
    }
    const bar = document.createElement("div");
    bar.id = "mpPop";
    bar.innerHTML = '<div id="mpCard"><div id="mpBell"><svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg></div><h2>Stay in the loop</h2><div id="mpBannerSlot"></div><button type="button" id="mpBannerClose" style="background:none;border:0;color:#888;font:inherit;font-size:14px;margin-top:6px;padding:8px;cursor:pointer">Not now</button></div>';
    document.body.appendChild(bar);
    const close = () => { try { localStorage.setItem("mpDismissed", String(Date.now())); } catch (e) {} bar.remove(); };
    bar.querySelector("#mpBannerClose").onclick = close;
    const slot = bar.querySelector("#mpBannerSlot");
    const done = () => { if (slot.querySelector("#mpOff")) { bar.querySelector("h2").textContent = "Notifications are on"; bar.querySelector("#mpBannerClose").textContent = "Close"; setTimeout(() => bar.remove(), 2500); } };
    if (needInstall) {
      bar.querySelector("h2").textContent = "Get notifications";
      slot.innerHTML = '<div class="mp-box"><p>Notifications only work if you add Muse Archive to your Home Screen as an app.</p><p style="text-align:left;margin:0 0 6px">' + (isIOS
        ? '1. Tap the <b style="display:inline;color:#fff">Share</b> button in Safari.<br>2. Tap <b style="display:inline;color:#fff">Add to Home Screen</b>.<br>3. Open Muse Archive from your Home Screen and sign in.'
        : '1. Tap the <b style="display:inline;color:#fff">menu</b> button (three dots) in your browser.<br>2. Tap <b style="display:inline;color:#fff">Add to Home screen</b> or <b style="display:inline;color:#fff">Install app</b>.<br>3. Open Muse Archive from your Home Screen and sign in.') + '</p></div>';
      bar.querySelector("#mpBannerClose").textContent = "Got it";
      return;
    }
    await mount(slot);
    done();
    new MutationObserver(done).observe(slot, { childList: true });
  }
  if (/^\/(index\.html)?$/.test(location.pathname)) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", promptBanner); else promptBanner();
  }

  return { mount, supported };
})();
