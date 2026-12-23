/* Muse Archive service worker: shows push notifications and opens the site when one is tapped. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : "" }; }
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title || "Muse Archive", {
      body: data.body || "",
      icon: "/images/app/icon-192.png",
      badge: "/images/app/badge.png",
      data: { url: data.url || "/" },
    });
    // red number on the app icon = how many notifications are waiting
    try {
      const shown = await self.registration.getNotifications();
      if (self.navigator && navigator.setAppBadge) await navigator.setAppBadge(shown.length || 1);
    } catch (e) {}
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) { if ("focus" in c) { c.navigate && c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
