import { authenticatedFetch } from "@/lib/auth-session";
import type { ContactFilters, ContactResult, NamedView, SavedView, Sort, ViewDefinition } from "./model";

const reportsBase = process.env.NEXT_PUBLIC_REPORTS_API_URL ?? "http://localhost:8006";
const whatsappBase = process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005";
const presetUrl = `${reportsBase}/api/reports/customer-views/presets`;

export const CSV_EXPORT_LIMIT = 10_000;
export type ExportOptions =
  | { format: "pdf" }
  | { format: "csv"; csvDelimiter: "," | ";" };

async function request(url: string, instance: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("x-crm-instance", instance);
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  const response = await authenticatedFetch(url, { ...init, headers, cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: unknown } | null;
    const detail = typeof body?.message === "string" ? body.message : "";
    const duplicate = "Já existe um filtro rápido com esse nome nesta visão.";
    let message: string;
    switch (response.status) {
      case 400: message = "Confira os filtros, as colunas e a ordenação da visão."; break;
      case 403: message = "Sua conta não tem acesso a esta visão."; break;
      case 409:
        message = detail === duplicate || detail === "Já existe um preset com esse nome nesta visão."
          ? duplicate
          : "A empresa mudou. Reabra a tela de clientes.";
        break;
      case 413: message = "O resultado excede o limite. Aplique mais filtros e tente novamente."; break;
      case 422:
        message = detail === `A exportação aceita até ${CSV_EXPORT_LIMIT.toLocaleString("pt-BR")} linhas. Refine os filtros e tente novamente.`
          ? detail
          : "Não foi possível exportar a visão. Confira os filtros e o acesso à empresa.";
        break;
      default: message = "Não foi possível concluir a operação. Tente novamente.";
    }
    throw new Error(message);
  }
  return response;
}

async function requestData<T>(url: string, instance: string, init?: RequestInit): Promise<T> {
  const response = await request(url, instance, init);
  return ((await response.json()) as { data: T }).data;
}

export function readPresets(instance: string, signal: AbortSignal) {
  return requestData<SavedView[]>(presetUrl, instance, { signal });
}

export function savePreset(instance: string, preset: NamedView, signal: AbortSignal, id?: string) {
  return requestData<SavedView>(id ? `${presetUrl}/${encodeURIComponent(id)}` : presetUrl, instance, {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(preset),
    signal,
  });
}

export function removePreset(instance: string, id: string, signal: AbortSignal) {
  return request(`${presetUrl}/${encodeURIComponent(id)}`, instance, { method: "DELETE", signal });
}

export function queryContacts(
  instance: string,
  filters: ContactFilters,
  sort: Sort,
  page: number,
  pageSize: number,
  signal: AbortSignal,
) {
  return requestData<ContactResult>(`${whatsappBase}/api/whatsapp/reports/new-contacts/query`, instance, {
    method: "POST",
    body: JSON.stringify({ filters, sort, page, pageSize }),
    signal,
  });
}

export async function exportCustomerView(
  instance: string,
  { view, ...definition }: ViewDefinition,
  options: ExportOptions,
  signal: AbortSignal,
) {
  const response = await request(`${reportsBase}/api/reports/customer-views/${view}/export`, instance, {
    method: "POST",
    body: JSON.stringify({ ...definition, ...options }),
    signal,
  });
  const blob = await response.blob();
  if (signal.aborted) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const disposition = response.headers.get("content-disposition");
  link.href = url;
  link.download = disposition?.match(/filename="([^"]+)"/)?.[1] ?? `${view}.${options.format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
