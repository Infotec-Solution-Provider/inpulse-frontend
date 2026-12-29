import { USERS_URL } from "./user-monitor-config";

export const crmSessionPresenceUrl = USERS_URL.replace(/\/$/, "") + "/api/crm/session-presence";

export function presenceHeaders(instance: string, token: string) {
  return { Authorization: `Bearer ${token}`, "X-CRM-Instance": instance };
}

export async function readCrmSessionPresence(instance: string, token: string, signal: AbortSignal) {
  const response = await fetch(crmSessionPresenceUrl, {
    cache: "no-store",
    headers: presenceHeaders(instance, token),
    signal,
  });
  if (!response.ok) return null;
  const { data } = await response.json() as { data?: { crmDay?: unknown; seconds?: unknown } };
  if (typeof data?.crmDay !== "string" || typeof data.seconds !== "number" ||
      !Number.isFinite(data.seconds) || data.seconds < 0) return null;
  return { crmDay: data.crmDay, seconds: data.seconds };
}
