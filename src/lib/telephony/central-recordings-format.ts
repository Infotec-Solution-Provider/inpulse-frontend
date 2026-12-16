import { downloadReportFile } from "@/lib/reports/filters";
import type { CentralRecording, CentralRecordingFilters, RecordingDirection, RecordingSource } from "./central-recordings-api";

const localDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const localDateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "medium",
});

export function defaultRecordingFilters(): CentralRecordingFilters {
  const today = localDate.format(new Date());
  return {
    from: `${today.slice(0, 7)}-01`, to: today, operator: "", customer: "", direction: "",
    source: "", result: "", contact: "", success: "", sale: "",
  };
}

export function recordingDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : localDateTime.format(date);
}

export function isRecordingFileDate(item: Pick<CentralRecording, "source" | "dateSource">) {
  return item.source === "delphi" && item.dateSource === "file-mtime";
}

export function recordingDirection(value: RecordingDirection | null) {
  if (value === "incoming") return "Recebida";
  if (value === "outgoing") return "Realizada";
  return "";
}

export function recordingSource(value: RecordingSource) {
  return value === "web" ? "CRM web" : "Acervo Delphi";
}

export function recordingFlag(value: boolean | null) {
  if (value == null) return "";
  return value ? "Sim" : "Não";
}

export async function downloadRecordingWorkbook(
  items: CentralRecording[],
  filters: CentralRecordingFilters,
  signal: AbortSignal,
) {
  const { utils, write } = await import("xlsx");
  if (signal.aborted) return;
  // All cells are explicit string values. Names and phone numbers retain their literal representation.
  const rows = items.map((item) => [
    recordingDateTime(item.recordedAt), isRecordingFileDate(item) ? "Data do arquivo" : "Horário da ligação",
    recordingSource(item.source), recordingDirection(item.direction),
    String(item.operatorId ?? ""), item.operatorName ?? "", String(item.customerId ?? ""), item.customerName ?? "",
    item.number ?? "", String(item.resultId ?? ""), item.resultName ?? "",
    recordingFlag(item.contact), recordingFlag(item.success), recordingFlag(item.sale), String(item.historyId ?? ""),
  ]);
  const sheet = utils.aoa_to_sheet([
    ["Data e hora (São Paulo)", "Origem da data", "Origem", "Direção", "Código do operador", "Operador", "Código do cliente", "Cliente",
      "Telefone", "Código do resultado", "Resultado", "Contato", "Sucesso", "Venda", "Histórico"],
    ...rows,
  ]);
  sheet["!cols"] = [23, 22, 16, 13, 19, 27, 18, 35, 20, 19, 28, 11, 11, 11, 13].map((wch) => ({ wch }));
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, sheet, "Gravações");
  const bytes = write(workbook, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  downloadReportFile(`gravacoes-${filters.from}-a-${filters.to}.xlsx`,
    new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}
