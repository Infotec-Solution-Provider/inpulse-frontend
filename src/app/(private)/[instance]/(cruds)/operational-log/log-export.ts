import { eventOperator, eventSubject, fetchLogDetails, fetchLogTimeline, fieldLabel, formatLogDay, formatLogTime, operationLabel, sourceLabel, type LogCursor, type LogFilters, type LogMode } from "./operational-log";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";

// Quote every cell and neutralize spreadsheet formulas, including after leading whitespace.
function cell(value: string | number | null | undefined) {
  let text = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export async function exportLog(context: CrmRequestContext, mode: LogMode, filters: LogFilters, signal: AbortSignal) {
  const rows: (string | number | null)[][] = [["Evento", "Data", "Hora", "Operação", "Origem", "Cliente ou registro", "Código do cliente", "Operador", "Login", "Campo", "Valor anterior", "Valor novo"]];
  let cursor: LogCursor | null = null;
  const seenPages = new Set<string>();
  do {
    const page = await fetchLogTimeline(context, mode, filters, signal, cursor);
    for (const event of page.data) {
      let detailCursor: number | null = null;
      const seenDetails = new Set<number>();
      let found = false;
      do {
        const details = await fetchLogDetails(context, event.CODIGOLOG, signal, detailCursor);
        for (const detail of details.data) {
          found = true;
          rows.push([event.CODIGOLOG, formatLogDay(event.DATA_HORA), formatLogTime(event.DATA_HORA), operationLabel(event.OPERACAO), sourceLabel(event.TABELA), eventSubject(event, mode), event.CLIENTE_CODIGO, eventOperator(event), event.LOGIN, fieldLabel(detail.CAMPO), detail.OLD_VALOR === null ? "Sem valor" : detail.OLD_VALOR, detail.NEW_VALOR === null ? "Sem valor" : detail.NEW_VALOR]);
        }
        detailCursor = details.next;
        if (detailCursor !== null && seenDetails.has(detailCursor)) throw new Error("Paginação de detalhes repetida");
        if (detailCursor !== null) seenDetails.add(detailCursor);
      } while (detailCursor !== null);
      if (!found) rows.push([event.CODIGOLOG, formatLogDay(event.DATA_HORA), formatLogTime(event.DATA_HORA), operationLabel(event.OPERACAO), sourceLabel(event.TABELA), eventSubject(event, mode), event.CLIENTE_CODIGO, eventOperator(event), event.LOGIN, "", "", ""]);
    }
    cursor = page.next;
    const key = cursor && JSON.stringify(cursor);
    if (key && seenPages.has(key)) throw new Error("Paginação do histórico repetida");
    if (key) seenPages.add(key);
  } while (cursor !== null);
  if (signal.aborted) return;
  const csv = "\ufeff" + rows.map(row => row.map(cell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `historico-alteracoes-${filters.from}-${filters.to}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
