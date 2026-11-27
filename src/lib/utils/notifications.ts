export function safeNotification(title: string, options?: NotificationOptions) {
  if (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    try {
      new Notification(title, options);
    } catch {
      // Some mobile browsers only display notifications through a service worker.
      void navigator.serviceWorker?.getRegistration().then((registration) =>
        registration?.showNotification(title, options),
      ).catch(() => undefined);
    }
  }
}
