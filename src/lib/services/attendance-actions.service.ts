import ApiClient from "@/lib/sdk-local/api-client";

export type AttendanceActionType = "OPENED" | "ASSIGNED" | "TRANSFERRED" | "PRIORITY_CHANGED" | "FINISHED";
export type AttendanceActionScope = "attendance" | "monitor";

export interface AttendanceAction {
  id: string;
  type: AttendanceActionType;
  occurredAt: string;
  actorName: string | null;
  source?: string | null;
  fromUserName?: string | null;
  toUserName?: string | null;
  fromSectorName?: string | null;
  toSectorName?: string | null;
  previousPriority?: string | null;
  priority?: string | null;
  reason?: string | null;
  result?: string | null;
  legacyText?: string | null;
}

interface AttendanceActionPage {
  events: AttendanceAction[];
  nextCursor: string | null;
}

const client = new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005");

export async function loadAttendanceActions(
  scope: AttendanceActionScope,
  chatId: number,
  type: AttendanceActionType | "",
  cursor: string | null,
  signal: AbortSignal,
) {
  const basePath = scope === "monitor" ? "/api/whatsapp/monitor/chats/wpp" : "/api/whatsapp/chats";
  const response = await client.ax.get<{ data: AttendanceActionPage }>(`${basePath}/${chatId}/actions`, {
    params: { limit: 30, type: type || undefined, cursor: cursor ?? undefined },
    signal,
  });
  const page = response.data.data;
  if (!page || !Array.isArray(page.events)) throw new Error("Histórico de ações inválido.");
  return page;
}
