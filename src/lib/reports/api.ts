import axios from "axios";
import { Dashboard, Metric, TableMeta, ReportJob } from "@/types/reports";
import type {
  GeneratedReportArtifact,
  GeneratedReportBlock,
  GeneratedReportExecution,
} from "@/types/generated-reports";
import { authenticatedFetch } from "@/lib/auth-session";

const BASE_URL = process.env.NEXT_PUBLIC_REPORTS_API_URL ?? "http://localhost:8006";

async function fetchApi<T>(path: string, init?: RequestInit): Promise<T> {
  const authHeader = axios.defaults.headers["authorization"] as string | undefined;

  const res = await authenticatedFetch(`${BASE_URL}/api/reports${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(authHeader ? { Authorization: authHeader } : {}),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? err.message ?? `HTTP ${res.status}`);
  }

  if (res.status === 204) return undefined as T;

  const body = await res.json().catch(() => null);
  if (body && typeof body === "object" && "data" in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

export const getTables = () => fetchApi<TableMeta[]>("/metric-tables");

export const getMetrics = (signal?: AbortSignal) => fetchApi<Metric[]>("/metrics", { signal });

export const createMetric = (
  data: Omit<Metric, "id" | "instance" | "createdBy" | "isActive" | "createdAt">,
) => fetchApi<Metric>("/metrics", { method: "POST", body: JSON.stringify(data) });

export const deleteMetric = (id: string) => fetchApi<void>(`/metrics/${id}`, { method: "DELETE" });

export const getDashboards = (signal?: AbortSignal) =>
  fetchApi<Dashboard[]>("/dashboards", { signal });

export const getDashboard = (id: string, signal?: AbortSignal) =>
  fetchApi<Dashboard>(`/dashboards/${id}`, { signal });

export const createDashboard = (data: { name: string; description?: string }) =>
  fetchApi<Dashboard>("/dashboards", { method: "POST", body: JSON.stringify(data) });

export const addDashboardItem = (dashboardId: string, metricId: string, position?: number) =>
  fetchApi<void>(`/dashboards/${dashboardId}/items`, {
    method: "POST",
    body: JSON.stringify({ metricId, position }),
  });

export const removeDashboardItem = (dashboardId: string, itemId: string) =>
  fetchApi<void>(`/dashboards/${dashboardId}/items/${itemId}`, { method: "DELETE" });

export const executeDashboard = (
  dashboardId: string,
  filters: Record<string, Record<string, unknown>>,
  signal?: AbortSignal,
) =>
  fetchApi<ReportJob[]>(`/dashboards/${dashboardId}/execute`, {
    method: "POST",
    body: JSON.stringify({ filters }),
    signal,
  });

export function listGeneratedReports(
  { page, search, status }: { page: number; search: string; status: string },
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ page: String(page) });
  if (search.trim()) params.set("q", search.trim());
  if (status !== "all") params.set("status", status);
  return fetchApi<{ items: GeneratedReportArtifact[]; page: number; hasNext: boolean }>(
    `/generated?${params}`,
    { signal },
  );
}

export const getGeneratedReport = (id: string, signal?: AbortSignal) =>
  fetchApi<GeneratedReportArtifact>(`/generated/${id}`, { signal });

export const executeGeneratedReport = (
  id: string,
  filters: Record<string, unknown>,
  signal?: AbortSignal,
) =>
  fetchApi<GeneratedReportExecution>(`/generated/${id}/execute`, {
    method: "POST",
    body: JSON.stringify({ filters }),
    signal,
  });

export const saveGeneratedReport = (id: string, blocks?: GeneratedReportBlock[]) =>
  fetchApi<GeneratedReportArtifact>(`/generated/${id}/save`, {
    method: "POST",
    body: JSON.stringify({ blocks }),
  });

export const copyGeneratedReport = (id: string) =>
  fetchApi<GeneratedReportArtifact>(`/generated/${id}/copy`, { method: "POST", body: "{}" });

export const updateGeneratedReportLayout = (id: string, blocks: GeneratedReportBlock[]) =>
  fetchApi<GeneratedReportArtifact>(`/generated/${id}/layout`, {
    method: "PATCH",
    body: JSON.stringify({ blocks }),
  });

export async function exportGeneratedReport(
  id: string,
  body: {
    format: "pdf" | "csv" | "png";
    filters: Record<string, unknown>;
    datasetId?: string;
    blockId?: string;
  },
): Promise<void> {
  const authHeader = axios.defaults.headers["authorization"] as string | undefined;
  const response = await authenticatedFetch(`${BASE_URL}/api/reports/generated/${id}/export`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authHeader ? { Authorization: authHeader } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(
      ((await response.json().catch(() => null)) as { message?: string } | null)?.message ??
        `HTTP ${response.status}`,
    );
  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition");
  const filename = disposition?.match(/filename="([^"]+)"/)?.[1] ?? `relatorio.${body.format}`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
