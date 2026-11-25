const base = (process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002").replace(/\/$/, "");
const route = `${base}/api/telephony/recordings`;

export interface RecordingSession { instance: string; token: string }
interface RecordingPolicy { enabled: boolean; maxBytes: number }
export interface CallRecording {
  id: string;
  direction: "incoming" | "outgoing";
  answeredAt: string;
  operatorId?: number;
  number?: string;
}
export type RecordingFilter = { historyId: number } | { scheduleId: number } | { unlinked: true };

function headers({ instance, token }: RecordingSession) {
  return { Authorization: /^Bearer\s/i.test(token) ? token : `Bearer ${token}`, "x-crm-instance": instance };
}

export async function getRecordingPolicy(session: RecordingSession, signal: AbortSignal): Promise<RecordingPolicy> {
  const response = await fetch(`${route}/status`, { headers: headers(session), cache: "no-store", signal });
  if (!response.ok) throw new Error("Não foi possível consultar a disponibilidade de gravações.");
  return response.json();
}

export async function listRecordings(session: RecordingSession, filter: RecordingFilter, signal: AbortSignal): Promise<CallRecording[]> {
  const params = new URLSearchParams(Object.entries(filter).map(([name, value]) => [name, String(value)]));
  const response = await fetch(`${route}?${params}`, { headers: headers(session), cache: "no-store", signal });
  if (!response.ok) throw new Error("Não foi possível consultar as gravações.");
  return response.json();
}

export async function fetchRecording(session: RecordingSession, id: string, signal: AbortSignal) {
  const response = await fetch(`${route}/${encodeURIComponent(id)}`, { headers: headers(session), cache: "no-store", signal });
  if (!response.ok) throw new Error("A gravação está indisponível.");
  return response.blob();
}

export async function uploadRecording(getSession: () => RecordingSession | null, id: string, data: Blob) {
  for (const delay of [0, 1500, 4000]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    const session = getSession();
    if (!session) return;
    const response = await fetch(`${route}/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { ...headers(session), "Content-Type": data.type },
      cache: "no-store",
      body: data,
      signal: AbortSignal.timeout(30000),
    }).catch(() => null);
    if (response?.ok) return;
    if (response && response.status < 500 && ![404, 409].includes(response.status)) break;
  }
  throw new Error("A ligação terminou, mas a gravação não foi salva.");
}
