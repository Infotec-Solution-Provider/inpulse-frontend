const LEGACY_CACHE_PREFIX = "inpulse-pwa-";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith(LEGACY_CACHE_PREFIX)).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function notificationUrl(value) {
  try {
    const url = new URL(typeof value === "string" ? value : "/", self.location.origin);
    if (url.origin === self.location.origin) return url;
  } catch {
    // An invalid or old notification can still open the CRM.
  }
  return new URL("/", self.location.origin);
}

self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    // Display a generic alert if the data could not be read.
  }
  event.waitUntil(self.registration.showNotification(payload?.title || "InPulse", {
    body: payload?.body || "Você recebeu uma nova notificação.",
    tag: payload?.tag,
    data: { url: notificationUrl(payload?.url).href },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destination = notificationUrl(event.notification.data?.url);

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tenantPath = destination.pathname;
    for (const client of windows) {
      const current = new URL(client.url);
      const base = current.pathname.startsWith("/nova/") ? "/nova" : "";
      const target = new URL(destination.href);
      target.pathname = base + tenantPath;
      if (client.url === target.href) return client.focus();
      if (tenantPath === "/" || current.origin !== target.origin ||
          (current.pathname !== target.pathname && !current.pathname.startsWith(target.pathname + "/"))) {
        continue;
      }
      try {
        const navigated = await client.navigate(target.href);
        if (navigated) return navigated.focus();
      } catch {
        // The window might have closed while handling the click.
      }
    }
    return self.clients.openWindow(destination.href);
  })());
});
