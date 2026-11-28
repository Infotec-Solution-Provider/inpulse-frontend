const home = new URL(self.registration.scope);
home.pathname = home.pathname.replace(/\/$/, "");

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));

self.addEventListener("push", event => {
  let payload;
  try { payload = event.data?.json(); } catch { /* Older providers can omit JSON. */ }
  const assigned = payload?.event === "new_conversation";
  const tag = /^chat-[1-9]\d*$/.test(payload?.tag) ? payload.tag : undefined;
  event.waitUntil(self.registration.showNotification(assigned ? "Nova conversa" : "Nova mensagem", {
    body: assigned ? "Uma conversa foi atribuída a você." : "Há uma nova mensagem no atendimento.",
    tag,
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      const current = new URL(client.url);
      if (current.origin === home.origin && current.pathname === home.pathname) {
        return client.focus();
      }
    }
    return self.clients.openWindow(home.href);
  })());
});
