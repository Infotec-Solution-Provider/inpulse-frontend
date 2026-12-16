export interface WebrtcConfig {
  websocketUrl: string;
  domain: string;
  extension: string;
  uri: string;
  authorizationUser: string;
  password: string;
  iceServers: RTCIceServer[];
  allowAutoAnswer?: boolean;
}

export type CallPhase = "idle" | "preparing" | "dialing" | "ringing" | "incoming" | "active" | "ended" | "failed";
export interface PhoneState {
  connection: "disconnected" | "connecting" | "ready" | "error";
  phase: CallPhase;
  number: string;
  dialedNumber?: string | null;
  extension: string;
  muted: boolean;
  error: string | null;
  startedAt: string | null;
  answeredAt?: string | null;
  minimumConversationSeconds?: number;
  endedAt: string | null;
  scheduleId: number | null;
  callId?: string | null;
  transferPending?: boolean;
  held?: boolean;
  holdPending?: boolean;
}

export const initialPhoneState: PhoneState = {
  connection: "disconnected", phase: "idle", number: "", extension: "", muted: false,
  error: null, startedAt: null, answeredAt: null, endedAt: null, scheduleId: null, callId: null, transferPending: false, held: false, holdPending: false,
};

export function isCallBusy(phase: CallPhase) {
  return ["preparing", "dialing", "ringing", "incoming", "active"].includes(phase);
}

export function minimumConversationRemaining(state: PhoneState, now = Date.now()): number {
  const minimum = state.minimumConversationSeconds ?? 0;
  if (state.phase !== "active" || state.scheduleId === null || !state.answeredAt || minimum <= 0) return 0;
  const answeredAt = Date.parse(state.answeredAt);
  return Number.isFinite(answeredAt) ? Math.max(0, Math.ceil((answeredAt + minimum * 1000 - now) / 1000)) : 0;
}

export const callPhaseLabels: Record<CallPhase, string> = {
  idle: "Sem ligação", preparing: "Preparando microfone", dialing: "Ligando",
  ringing: "Chamando", incoming: "Chamada recebida", active: "Em conversa",
  ended: "Ligação encerrada", failed: "Ligação não completada",
};

export function normalizeDialTarget(value: string): string {
  const number = value.replace(/[\s().-]/g, "");
  if (!/^\+?[0-9*#]{1,32}$/.test(number)) throw new Error("Informe um telefone ou ramal válido.");
  return number;
}
