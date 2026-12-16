import { isAxiosError } from "axios";
import customersService from "@/lib/services/customers.service";
import { downloadReportCsv } from "@/lib/reports/filters";
import { readRequestLimitMessage } from "@/lib/utils/read-request-limit";

export interface ReceptiveFilters {
  view: "received" | "missed";
  from?: string;
  to?: string;
  operatorId?: number;
  status?: "all" | "finished" | "unfinished";
  customerLink?: "all" | "linked" | "unlinked";
  exceededOnly?: boolean;
}

export interface ReceptiveCall {
  id: number;
  operatorId: number | null;
  operatorName: string | null;
  phone: string | null;
  receivedAt: string | null;
  observation: string | null;
  customerId?: number | null;
  customerName?: string | null;
  finishedAt?: string | null;
  result?: string | null;
  exceeded?: boolean | null;
  exceededTime?: string | null;
  action?: string | null;
}

export interface ReceptivePage {
  items: ReceptiveCall[];
  totalCount: number;
  page: number;
  pageSize: number;
  referenceDate: string;
  summary: { finishedCount: number; unfinishedCount: number; unlinkedCount: number } | null;
}

interface ReceptiveRequest {
  filters: ReceptiveFilters;
  page: number;
  pageSize: number;
}

const endpoint = "/api/customers/monitor/receptive";

async function post<T>(instance: string, path: string, body: object, signal: AbortSignal) {
  const response = await customersService.ax.post<{ data: T }>(path, body, {
    headers: { "x-crm-instance": instance },
    signal,
  });
  return response.data.data;
}

export async function searchReceptive(instance: string, request: ReceptiveRequest, signal: AbortSignal) {
  const data = await post<ReceptivePage>(instance, endpoint + "/search", request, signal);
  if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.totalCount) || data.totalCount < 0)
    throw new Error("Resposta inválida da monitoria do receptivo.");
  return data;
}

export async function exportReceptive(instance: string, filters: ReceptiveFilters, signal: AbortSignal) {
  const data = await post<{ items: ReceptiveCall[] }>(instance, endpoint + "/export", { filters }, signal);
  if (signal.aborted) return;
  const missed = filters.view === "missed";
  const headers = missed
    ? ["Código", "Data do registro", "Operador", "Telefone", "Motivo"]
    : ["Código", "Entrada", "Finalização", "Operador", "Código CRM", "Cliente", "Telefone", "Resultado",
      "Situação", "Ação", "Excedeu tempo", "Tempo excedido", "Observação"];
  const rows = data.items.map((call) => missed
    ? [call.id, call.receivedAt, call.operatorName, call.phone, call.observation]
    : [call.id, call.receivedAt, call.finishedAt, call.operatorName, call.customerId, call.customerName,
      call.phone, call.result, call.finishedAt ? "Finalizada" : "Sem finalização registrada", call.action,
      call.exceeded === null ? "" : call.exceeded ? "Sim" : "Não", call.exceededTime, call.observation]);
  downloadReportCsv(missed ? "perdas-registradas.csv" : "chamadas-receptivas.csv", headers, rows);
}

export function receptiveError(error: unknown, fallback: string): string {
  const message = readRequestLimitMessage(error);
  if (message) return message;
  if (isAxiosError(error) && error.response?.status === 422)
    return "O recorte excede o limite de 10.000 registros para exportação. Reduza o período ou use mais filtros.";
  return fallback;
}

/** SQL stores civil CRM timestamps. Keep their clock time on browsers in other time zones. */
export function displayReceptiveDate(value?: string | null): string {
  if (!value) return "—";
  const [day, time] = value.replace(" ", "T").split("T");
  const [year, month, date] = day.split("-");
  if (!year || !month || !date) return "—";
  return [`${date}/${month}/${year}`, time?.slice(0, 8)].filter(Boolean).join(" ");
}
