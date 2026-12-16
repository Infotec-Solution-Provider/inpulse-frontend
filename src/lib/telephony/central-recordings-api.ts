import { recordingHeaders, recordingRoute, type RecordingSession } from "./call-recording-api";

export const centralRecordingPath = "/telephony-recordings";
export const centralRecordingParameter = "feature_telephony_recordings_center_access";
const endpoint = `${recordingRoute}/central`;

export type RecordingSource = "web" | "delphi";
export type RecordingDirection = "incoming" | "outgoing";
export interface CentralRecording {
  id: string;
  source: RecordingSource;
  recordedAt: string;
  dateSource?: "filename" | "file-mtime";
  direction: RecordingDirection | null;
  operatorId: number | null;
  operatorName: string | null;
  customerId: number | null;
  customerName: string | null;
  resultId: number | null;
  resultName: string | null;
  contact: boolean | null;
  success: boolean | null;
  sale: boolean | null;
  historyId: number | null;
  number: string | null;
  format: string;
}
export interface CentralRecordingFilters {
  from: string;
  to: string;
  operator: string;
  customer: string;
  direction: string;
  source: string;
  result: string;
  contact: string;
  success: string;
  sale: string;
}
export interface CentralRecordingSearch {
  items: CentralRecording[];
  archiveUnavailable: boolean;
}
export interface CentralRecordingPage extends CentralRecordingSearch {
  nextCursor: string | null;
}

export class CentralRecordingError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function request(session: RecordingSession, suffix: string, signal: AbortSignal) {
  return fetch(`${endpoint}${suffix}`, {
    headers: recordingHeaders(session),
    cache: "no-store",
    signal,
  });
}

function searchParams(filters: CentralRecordingFilters, cursor?: string | null) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value.trim()) query.set(name, value.trim());
  }
  if (cursor) query.set("cursor", cursor);
  return query;
}

export async function getCentralRecordingAccess(session: RecordingSession, signal: AbortSignal) {
  const response = await request(session, "/access", signal);
  if ([401, 403, 404].includes(response.status)) return false;
  if (!response.ok) throw new Error("Não foi possível conferir o acesso à Central.");
  const data = await response.json() as { enabled: boolean };
  return data.enabled === true;
}

const filterLimitMessage = "Escolha um período de até 93 dias ou refine os filtros.";

export async function getCentralRecordingPage(
  session: RecordingSession,
  filters: CentralRecordingFilters,
  cursor: string | null,
  signal: AbortSignal,
): Promise<CentralRecordingPage> {
  const response = await request(session, `?${searchParams(filters, cursor)}`, signal);
  if (!response.ok) {
    const message = response.status === 400
      ? "Confira as datas e os dados informados nos filtros."
      : response.status === 422 ? filterLimitMessage : "Não foi possível consultar as gravações.";
    throw new CentralRecordingError(response.status, message);
  }
  return response.json();
}

export async function getCentralRecordingExport(
  session: RecordingSession,
  filters: CentralRecordingFilters,
  signal: AbortSignal,
): Promise<CentralRecordingSearch> {
  const response = await request(session, `/export?${searchParams(filters)}`, signal);
  if (!response.ok) {
    let message = "Não foi possível exportar as gravações.";
    if (response.status === 422) {
      const error = await response.json().catch(() => null) as { code?: string } | null;
      message = error?.code === "RECORDINGS_FILTER_LIMIT" ? filterLimitMessage
        : "O Excel comporta até 10 mil gravações nesta consulta. Reduza o período ou refine os filtros.";
    }
    throw new CentralRecordingError(response.status, message);
  }
  return response.json();
}

export async function getCentralRecordingAudio(
  session: RecordingSession,
  { source, id }: Pick<CentralRecording, "source" | "id">,
  signal: AbortSignal,
  download = false,
) {
  const response = await request(session, `/${source}/${encodeURIComponent(id)}${download ? "?download=1" : ""}`, signal);
  if (!response.ok) throw new CentralRecordingError(response.status, "O áudio desta gravação está indisponível.");
  return response.blob();
}
