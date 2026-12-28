const base = `${process.env["NEXT_PUBLIC_MARKETING_URL"] || "http://localhost:8007"}/api/marketing/user-goals`;

export function userGoalsEnabled(instance: string) {
  return process.env.NEXT_PUBLIC_USER_GOALS_TENANTS?.split(",").some((entry) => entry.trim() === instance) === true;
}

export interface GoalIndicator {
  label: string;
  unit: string;
  direction: "higher" | "lower";
  aggregation: "count" | "distinct" | "sum" | "average";
}

export function formatGoalValue(value: number | null, indicator?: GoalIndicator) {
  if (value === null) return "Sem amostra";
  if (indicator?.unit === "BRL") return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return [value.toLocaleString("pt-BR", { maximumFractionDigits: 2 }), indicator?.unit].filter(Boolean).join(" ");
}

export const formatGoalDate = (date: string) => date.split("-").reverse().join("/");
export const formatGoalInstant = (date: string, timeZone: string) => new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone,
}).format(new Date(date));

export interface Person { id: number; name: string }
export interface GoalDraft {
  kind: "individual" | "collective";
  indicator: string;
  target: number;
  startOn: string;
  endOn: string;
  visible: boolean;
  participantIds: number[];
}
export interface Measure { value: number | null; samples: number; sum: number }
export interface GoalReading {
  state: "available" | "no_sample" | "scheduled" | "unavailable";
  through?: string;
  total?: Measure;
  participants?: (Measure & { id: number })[];
  met?: boolean;
  reason?: string;
}
export interface GoalVersion extends Omit<GoalDraft, "participantIds"> {
  version: number;
  participants: Person[];
  participantCount: number;
  timeZone: string;
  formulaVersion: number;
  action?: string;
  reason?: string | null;
  createdAt: string;
  evaluation: (GoalReading & { firstMetAt: string | null; observedAt: string; lastValid?: GoalReading }) | null;
}
export interface UserGoal extends GoalVersion {
  id: string;
  status: "open" | "closed" | "cancelled";
  canManage: boolean;
}
export interface GoalOptions {
  canManage: boolean;
  canSelectParticipants: boolean;
  canReadLegacy: boolean;
  indicators: Record<string, GoalIndicator>;
}
export interface LegacyGoal { sourceId: number; year: number; month: number; target: string | null; importedAt: string }
type Page<T, Cursor> = { items: T[]; next: Cursor | null };

export class UserGoalsClient {
  constructor(private readonly token: string, private readonly instance: string) {}

  private async request<T>(path: string, signal?: AbortSignal, body?: object, method = "GET"): Promise<T> {
    const response = await fetch(base + path, {
      method, signal, cache: "no-store", headers: {
        authorization: this.token.startsWith("Bearer ") ? this.token : `Bearer ${this.token}`,
        "x-crm-instance": this.instance,
        ...(body && { "content-type": "application/json" }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    const value = await response.json().catch(() => null) as { data?: T; message?: string } | null;
    if (!response.ok || value?.data === undefined) throw new Error(value?.message ?? "Não foi possível consultar as metas.");
    return value.data;
  }

  options(signal: AbortSignal) { return this.request<GoalOptions>("/options", signal); }
  goals(filter: { first?: string; last?: string; mine: boolean; after?: string }, signal: AbortSignal) {
    const params = new URLSearchParams({ mine: filter.mine ? "1" : "0" });
    if (filter.first) params.set("first", filter.first);
    if (filter.last) params.set("last", filter.last);
    if (filter.after) params.set("after", filter.after);
    return this.request<Page<UserGoal, string>>(`?${params}`, signal);
  }
  people(search: string, after: number, signal: AbortSignal, archive = false) {
    return this.request<Page<Person, number>>(`/participants?${new URLSearchParams({ search, after: String(after), ...(archive && { archive: "1" }) })}`, signal);
  }
  history(id: string, before?: number, signal?: AbortSignal) {
    return this.request<Page<GoalVersion, number>>(`/${id}/history${before ? `?before=${before}` : ""}`, signal);
  }
  legacy(userId: number, after: number, signal: AbortSignal) {
    return this.request<Page<LegacyGoal, number>>(`/legacy?userId=${userId}&after=${after}`, signal);
  }
  create(draft: GoalDraft, requestId: string) {
    return this.request<{ ids: string[] }>("", undefined, { draft, requestId }, "POST");
  }
  update(id: string, version: number, operation: { action: "edit"; draft: GoalDraft } | { action: "cancel" | "close"; reason: string }) {
    return this.request<{ id: string; version: number }>(`/${id}`, undefined, { version, ...operation }, "PATCH");
  }
}
