"use client";

import { useEffect } from "react";

export function PwaRegistration({ nunes = false }: { nunes?: boolean }) {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    const register = async () => {
      try {
        const scope = nunes ? "/nova/nunes/" : "/";
        const registration = await navigator.serviceWorker.register(scope + "sw.js", {
          scope,
          updateViaCache: "none",
        });
        await registration.update();
      } catch {
        // PWA support is optional; ignore registration failures.
      }
    };

    void register();
  }, [nunes]);

  return null;
}
