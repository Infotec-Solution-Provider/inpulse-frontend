"use client";

import { useSyncExternalStore } from "react";

function subscribe() {
  return () => {};
}

function isEnabled() {
  const { hostname } = window.location;
  return hostname === "homolog.infotecrs.inf.br" ||
    ((hostname === "localhost" || hostname === "127.0.0.1") &&
      process.env.NEXT_PUBLIC_G32_DELPHI_ENABLED === "true");
}

export function useDelphiOperatorHistoryEnabled() {
  return useSyncExternalStore(subscribe, isEnabled, () => false);
}
