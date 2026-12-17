import { downloadReportCsv } from "@/lib/reports/filters";
import type { TelephonyMonitorItem, TelephonyMonitorMode } from "./types";
import { displayDate } from "./components/presentation";

const headers = [
  "Código CRM", "Cliente", "Nome fantasia", "CPF/CNPJ", "Telefone", "Cidade", "UF",
  "Código do agendamento", "Agendamento", "Campanha", "Operador da agenda", "Operador do cliente",
  "Ligações no mês", "Contatos no mês", "Previsão de recompra", "Último contato", "Última compra",
];

/** Export only rows actually selected. Snapshots reflect selection or the last page visit. */
export function selectedTelephonyRows(
  ids: ReadonlySet<number>,
  snapshots: ReadonlyMap<number, TelephonyMonitorItem>,
  mode: TelephonyMonitorMode,
): unknown[][] {
  if (!ids.size) throw new Error("Selecione pelo menos um registro para exportar.");
  return [...ids].map((id) => {
    const item = snapshots.get(id);
    const itemId = mode === "schedules" ? item?.schedule?.id : item?.customer.id;
    if (!item || item.kind !== mode || itemId !== id)
      throw new Error("Não foi possível recuperar toda a seleção. Refaça a seleção antes de exportar.");
    return [
      item.customer.id, item.customer.name, item.customer.tradeName, item.customer.document,
      item.customer.phone, item.customer.city, item.customer.state, item.schedule?.id,
      item.schedule ? displayDate(item.schedule.at) : "", item.schedule?.campaignName,
      item.schedule?.operatorName, item.customer.operatorName,
      item.metrics.monthCalls, item.metrics.monthContacts,
      displayDate(item.metrics.nextRepurchaseAt, false), displayDate(item.metrics.lastContactAt, false),
      displayDate(item.metrics.lastPurchaseAt, false),
    ];
  });
}

export function exportSelectedTelephonyCsv(
  ids: ReadonlySet<number>, snapshots: ReadonlyMap<number, TelephonyMonitorItem>, mode: TelephonyMonitorMode,
) {
  const rows = selectedTelephonyRows(ids, snapshots, mode);
  downloadReportCsv("agenda-telefonica-selecao.csv", headers, rows);
}
