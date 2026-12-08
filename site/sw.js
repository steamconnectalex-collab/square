/* Shiqi — service worker for Web Push. No message contents are cached. */
self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; }
    catch { try { data = { body: event.data?.text() || "" }; } catch { data = {}; } }

    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (windows.some((client) => client.visibilityState === "visible")) return;

    const title = String(data.title || "Shiqi").slice(0, 120);
    const body = String(data.body || "Você tem uma nova notificação.").slice(0, 240);
    const tag = String(data.tag || "shiqi-notification").slice(0, 120);
    const relative = typeof data.url === "string" && data.url.startsWith("/") && !data.url.startsWith("//")
      ? data.url : "/app";

    await self.registration.showNotification(title, {
      body,
      icon: "/favicon.svg",
      badge: "/favicon.svg",
      tag,
      renotify: false,
      data: { url: relative },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const relative = event.notification.data?.url;
    const target = typeof relative === "string" && relative.startsWith("/") && !relative.startsWith("//")
      ? relative : "/app";
    const url = new URL(target, self.location.origin);
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        if (client.navigate && url.pathname !== new URL(client.url).pathname) await client.navigate(url.href);
        return;
      }
    }
    await self.clients.openWindow(url.href);
  })());
});
