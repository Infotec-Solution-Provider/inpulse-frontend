export const USERS_URL = process.env.NEXT_PUBLIC_USERS_URL || "http://localhost:8001";
const homologPilot = USERS_URL.replace(/\/$/, "") === "https://homolog.infotecrs.inf.br/_svc/users";
const enablement = process.env.NEXT_PUBLIC_USER_MONITOR_ENABLED ?? (homologPilot ? "true" : "false");
const allowlist = process.env.NEXT_PUBLIC_USER_MONITOR_TENANTS ?? (homologPilot ? "infotec" : "");
const tenants = new Set(allowlist.split(",").map((value) => value.trim()).filter(Boolean));

export function isUserMonitorEnabled(instance: string) {
  return enablement === "true" && tenants.has(instance);
}
