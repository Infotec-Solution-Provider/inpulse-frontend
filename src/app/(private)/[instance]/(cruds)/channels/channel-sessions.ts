import type { ChannelFunctionalHealth, ChannelMessageHealth } from "./channel-health-summary";
import type { SessionTopology, TopologySession } from "./session-topology";

export type Stability = "STABLE" | "ATTENTION" | "UNSTABLE" | "NO_DATA" | "OFF";

export interface SessionHealth {
  sessionId: string;
  library: TopologySession["library"];
  monitorRole: TopologySession["monitorRole"];
  monitorGroupId: string | null;
  enabled: boolean;
  available: boolean | null;
  enrollmentPending?: boolean;
  connectionState: string | null;
  stability: Stability;
  stabilityReason: string;
  lastObservedAt: string | null;
  connectedSince: string | null;
  disconnections24h: number | null;
  receiveCheck: {
    status: "PASSED" | "FAILED" | "SKIPPED";
    completedAt: string;
    expiresAt: string;
    latencyMs: number | null;
  } | null;
  events?: { state: string; occurredAt: string; reason: string | null }[] | null;
}

export interface Channel {
  id: number;
  name: string;
  phone: string | null;
  sessionId?: string | null;
  monitorGroupId?: string | null;
  snapshot?: { state: string; currentOperationId?: string | null } | null;
  functionalHealth?: ChannelFunctionalHealth | null;
  messageHealth?: ChannelMessageHealth | null;
  sessions?: SessionHealth[] | null;
}

export interface ChannelMember extends TopologySession {
  health?: SessionHealth;
}

export function members(channel: Channel, topology?: SessionTopology | null): ChannelMember[] {
  const measurements = channel.sessions ?? [];
  if (topology) {
    return topology.sessions.map((session) => ({
      ...session,
      health: measurements.find((measurement) => measurement.sessionId === session.sessionId),
    }));
  }
  return measurements.map((session) => ({
    ...session,
    available: session.available ?? Boolean(session.connectionState),
    health: session,
  }));
}

export const healthLabels: Record<Stability, string> = {
  STABLE: "Estável",
  ATTENTION: "Atenção",
  UNSTABLE: "Instável",
  NO_DATA: "Sem dados",
  OFF: "Fora da avaliação",
};

export function memberHealth(member: ChannelMember): { state: Stability; reason: string } {
  if (!member.enabled) return { state: "OFF", reason: "Esta sessão está desligada." };
  if (member.enrollmentPending)
    return { state: "ATTENTION", reason: "A sessão aguarda autenticação do grupo." };
  if (
    member.health?.enabled &&
    member.health.stability !== "OFF" &&
    member.health.connectionState === member.connectionState
  ) {
    return { state: member.health.stability, reason: member.health.stabilityReason };
  }
  return {
    state: "NO_DATA",
    reason: "Aguardando uma leitura de saúde para o estado atual desta sessão.",
  };
}

export function channelHealth(sessions: ChannelMember[], known: boolean) {
  if (sessions.length && sessions.every(member => member.library === "SIMULATOR")) {
    return { group: "simulation", state: "OFF", label: "Simulação" } as const;
  }
  const active = sessions
    .filter((member) => member.enabled && member.library !== "SIMULATOR")
    .map((member) => memberHealth(member).state);
  const alerts = active.filter((state) => state === "ATTENTION" || state === "UNSTABLE");
  if (alerts.length) {
    const one = alerts.length === 1;
    const unstable = alerts.includes("UNSTABLE");
    return {
      group: "attention",
      state: unstable ? "UNSTABLE" : "ATTENTION",
      label: one
        ? unstable
          ? "1 sessão instável"
          : "1 sessão em atenção"
        : alerts.length + " sessões em atenção",
    };
  }
  if (!active.length || active.includes("NO_DATA")) {
    return {
      group: "no-data",
      state: "NO_DATA",
      label:
        known && !active.length
          ? "Sem sessões ativas"
          : active.includes("STABLE")
            ? "Leitura parcial"
            : "Sem dados",
    };
  }
  return {
    group: "stable",
    state: "STABLE",
    label: active.length === 1 ? "Sessão estável" : "Sessões estáveis",
  };
}

export function dateLabel(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Sem registro";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" }).format(
    new Date(value),
  );
}

export function duration(value: string | null | undefined, now: number) {
  if (!value || !Number.isFinite(Date.parse(value))) return "—";
  const seconds = Math.max(0, Math.floor((now - Date.parse(value)) / 1000));
  if (seconds < 60) return seconds + " s";
  if (seconds < 3600) return Math.floor(seconds / 60) + " min";
  return Math.floor(seconds / 3600) + " h " + Math.floor((seconds % 3600) / 60) + " min";
}

export const roleLabel = (member: ChannelMember) =>
  member.monitorRole === "SHADOW" ? "Apoio" : "Principal";
