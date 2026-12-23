/* Muse Archive notifications: registers the service worker on every page and gives MusePush.mount(el) a
   "Turn on notifications" button. Works for people who added the site to their Home Screen (and in desktop/Android browsers). */
const MusePush = (() => {
  const KEY = "BJSI7fc9kD37scZmoWeIf6912wfkUzMbW2bStU7wj4zKxjZzWtv0JKx4aIHsD8y_q_Wqr7L659e5YQvuqM-E_e8";
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const ua = navigator.userAgent || "";
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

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
      box("On. You'll hear about gifts and trade offers.", `<button type="button" class="pack-button ghost small" id="mpTest">Send a test</button><button type="button" class="pack-button ghost small" id="mpOff">Turn off</button>`);
      el.querySelector("#mpTest").onclick = async e => { e.target.disabled = true; try { await api("POST", { action: "test" }); } catch (err) { alert(err.message); } e.target.disabled = false; };
      el.querySelector("#mpOff").onclick = async () => { try { const s = await currentSub(); if (s) { await api("POST", { action: "unsubscribe", endpoint: s.endpoint }); await s.unsubscribe(); } } catch (err) { alert(err.message); } mount(el); };
      return;
    }
    box("Get a notification on this device when someone gifts you a card or sends a trade offer.", `<button type="button" class="pack-button small" id="mpOn">Turn on notifications</button>`);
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
    for (let i = 0; i < 40 && !(window.Clerk && Clerk.session); i++) await new Promise(r => setTimeout(r, 300));
    if (!(window.Clerk && Clerk.session)) return;
    if (supported) {
      if (Notification.permission === "denied") return;
      try { const sub = await currentSub(); if (sub) { const d = await api("GET", null, "?endpoint=" + encodeURIComponent(sub.endpoint)); if (d.subscribed) return; } } catch (e) {}
    } else if (!(isIOS && !standalone)) return;
    const bar = document.createElement("div");
    bar.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:9999;padding:12px 12px calc(12px + env(safe-area-inset-bottom,0px));background:rgba(5,5,5,.96);border-top:1px solid #A51D29;color:#fff;font-family:inherit;";
    bar.innerHTML = '<div id="mpBannerSlot"></div><div style="text-align:center;margin-top:8px"><button type="button" id="mpBannerClose" style="background:none;border:0;color:#999;font:inherit;font-size:13px;cursor:pointer;text-decoration:underline">Not now</button></div>';
    document.body.appendChild(bar);
    const close = () => { try { localStorage.setItem("mpDismissed", String(Date.now())); } catch (e) {} bar.remove(); };
    bar.querySelector("#mpBannerClose").onclick = close;
    const slot = bar.querySelector("#mpBannerSlot");
    await mount(slot);
    if (slot.querySelector("#mpTest")) { slot.querySelector("#mpTest").parentElement.querySelector("b").textContent = "Notifications are on"; setTimeout(() => bar.remove(), 3500); }
    new MutationObserver(() => { if (slot.querySelector("#mpTest")) setTimeout(() => bar.remove(), 3500); }).observe(slot, { childList: true });
  }
  if (/^\/(index\.html)?$/.test(location.pathname)) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", promptBanner); else promptBanner();
  }

  return { mount, supported };
})();
