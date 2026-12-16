import ApiClient from "@/lib/sdk-local/api-client";

export type BlockType =
  | "message"
  | "menu"
  | "question"
  | "condition"
  | "hours"
  | "handoff"
  | "ai_agent";
export interface Block {
  id: string;
  type: BlockType;
  title: string;
  text?: string;
  next?: string;
  options?: { label: string; next: string }[];
  answerKey?: string;
  equals?: string;
  yes?: string;
  no?: string;
  sectorId?: number;
  agentId?: number;
}
export interface Definition {
  entry: string;
  nodes: Block[];
  fallbackSectorId: number | null;
  timeoutMinutes: number;
  maxInvalid: number;
  schedule: { timezone: string; days: { day: number; start: string; end: string }[] };
}
export interface Named {
  id: number;
  name: string;
}
export interface AgentCatalog {
  enabled: boolean;
  agents: Named[];
}
export interface Activity {
  started: number;
  handedOff: number;
  averageSeconds: number | null;
  pendingIntervention: number;
  failed?: number;
  byReason: { label: string; count: number }[];
  bySector: { label: string; count: number }[];
  chats: { chatId: number; status: string }[];
}
export interface TriageChannel extends Named {
  phone?: string | null;
  paused: boolean;
  activeVersionNumber: number | null;
  hasDraft: boolean;
}
export interface TriageContext {
  isAdmin: boolean;
  channels: TriageChannel[];
  sectors: Named[];
}
export interface Draft {
  name: string;
  definition: Definition;
}
export interface LibraryBot extends Named {
  activeVersionId: number | null;
  paused: boolean;
  revision: number;
}
export interface ChannelBots {
  bots: LibraryBot[];
  defaultBotId: number | null;
}
export interface ManualChoice {
  botId: number;
  name: string;
  channelId: number;
  version: number;
}
export interface Detail extends Draft {
  botId: number;
  channelId: number;
  channelName: string;
  sectors: Named[];
  revision: number;
  activeVersionId: number | null;
  paused: boolean;
  versions: { id: number; number: number; name: string; createdAt: string; createdBy: number }[];
  history: { action: string; versionId: number | null; actorId: number; createdAt: string }[];
  activeDefinition: Definition | null;
  activeName: string | null;
  template: Definition;
}
export interface Issue {
  nodeId: string | null;
  field: string;
  message: string;
}
export interface Turn {
  messages: string[];
  state: { answers: Record<string, string> };
  visited: string[];
  handoff: { sectorId: number; reason: string } | null;
  aiHandoff?: { agentId: number; agentName: string };
}
export type SimEvent =
  | { type: "reply"; text: string; at?: string }
  | { type: "timeout"; at?: string };
const api = new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005");
export function triageApi(token: string, signal?: AbortSignal) {
  const config = {
    headers: { Authorization: `Bearer ${token}` },
    signal,
    skipAuthInjection: true,
    skipAuthRefresh: true,
  };
  const base = "/api/whatsapp/triage";
  async function request<T>(method: "get" | "post" | "put", path: string, data?: unknown) {
    const response = await api.ax.request<{ data: T }>({
      ...config,
      method,
      url: base + path,
      data,
    });
    return response.data.data;
  }
  return {
    context: () => request<TriageContext>("get", "/context"),
    agents: (id: number) => request<AgentCatalog>("get", `/channels/${id}/agents`),
    activity: (id: number) => request<Activity>("get", `/channels/${id}/activity`),
    takeover: (id: number, chatId: number) =>
      request("post", `/channels/${id}/chats/${chatId}/takeover`),
    manualOption: (id: number, chatId: number) =>
      request<{ available: boolean; bots: ManualChoice[] }>(
        "get",
        `/channels/${id}/chats/${chatId}/start`,
      ),
    startManual: (id: number, chatId: number, botId: number, requestId: string) =>
      request<{ chatId: number; started: boolean }>(
        "post",
        `/channels/${id}/chats/${chatId}/start`,
        { botId, requestId },
      ),
    bots: (id: number) => request<ChannelBots>("get", `/channels/${id}/bots`),
    createBot: (id: number, name: string) =>
      request<Detail>("post", `/channels/${id}/bots`, { name }),
    detail: (id: number, botId: number) => request<Detail>("get", `/channels/${id}/bots/${botId}`),
    save: (id: number, botId: number, revision: number, draft: Draft) =>
      request<Detail>("put", `/channels/${id}/bots/${botId}/draft`, { revision, ...draft }),
    validate: (id: number, definition: Definition) =>
      request<{ issues: Issue[] }>("post", `/channels/${id}/validate`, { definition }),
    simulate: (id: number, definition: Definition, events: SimEvent[], startTime: string) =>
      request<{ turns: Turn[]; issues: Issue[] }>("post", `/channels/${id}/simulate`, {
        definition,
        events,
        startTime,
      }),
    action: (
      id: number,
      botId: number,
      kind: "publish" | "pause" | "rollback",
      revision: number,
      versionId?: number,
    ) => request<Detail>("post", `/channels/${id}/bots/${botId}/${kind}`, { revision, versionId }),
    grants: (id: number) => request<{ users: Named[] }>("get", `/channels/${id}/grants`),
    operators: (search: string) =>
      request<{ users: Named[] }>("get", `/operators?search=${encodeURIComponent(search)}`),
    grant: (id: number, userId: number, enabled: boolean) =>
      request<{ users: Named[] }>("put", `/channels/${id}/grants/${userId}`, { enabled }),
  };
}
export type TriageApi = ReturnType<typeof triageApi>;
