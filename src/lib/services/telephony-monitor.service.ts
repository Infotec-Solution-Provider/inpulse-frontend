import type { TemporaryReviews } from "@/app/(private)/[instance]/monitor/telephony/schedule-batch";
import type { RepurchaseConfirmation } from "@/lib/components/repurchase-dialog";
import ApiClient from "../sdk-local/api-client";
import { AxiosHeaders } from "axios";
import { telephonyApiFilters } from "@/app/(private)/[instance]/monitor/telephony/api-filters";
import { civilScheduleValue } from "@/app/(private)/[instance]/monitor/telephony/schedule-edit";
import type { AuthRequestConfig } from "@/lib/auth-session";
import type {
  TelephonyMonitorFilters,
  TelephonyMonitorResult,
  TelephonyConsultationPage,
  TelephonyLookupParams,
  TelephonyLookupResult,
  TelephonyScheduleDetail,
  TelephonySchedulePatch,
  TelephonyScheduleSaveResult,
  TelephonyScheduleReceipt,
} from "@/app/(private)/[instance]/monitor/telephony/types";
import type { BatchConfirmation, BatchOptions, BatchPreview, BatchReceipt, BatchSelection } from "@/app/(private)/[instance]/monitor/telephony/schedule-batch";

const batchPath = "/api/customers/monitor/telephony/schedules/batch";
type ScheduleScope = "monitor" | "personal";

function schedulePath(id: number, scope: ScheduleScope) {
  return scope === "personal"
    ? `/api/customers/schedules/telephony/${id}/reschedule`
    : `/api/customers/monitor/telephony/schedules/${id}`;
}
const batchConfig = (instance: string, signal: AbortSignal): Partial<AuthRequestConfig> => ({
  headers: new AxiosHeaders({ "x-crm-instance": instance }), signal,
});

function sameIds(items: { customerId: number | null; scheduleId?: number }[], selection: BatchSelection) {
  const bySchedule = "scheduleIds" in selection;
  const ids = bySchedule ? selection.scheduleIds : selection.customerIds;
  const actual = new Set(items.map(item => bySchedule ? item.scheduleId : item.customerId));
  return items.length === ids.length && actual.size === ids.length && ids.every(id => actual.has(id));
}

function validBatchReceipt(value: BatchReceipt, operationId: string) {
  return value?.operationId === operationId && (value.status === "not_confirmed" ||
    (value.status === "applied" && Array.isArray(value.items) && value.items.length > 0 &&
      value.items.every(item => Number.isSafeInteger(item.customerId) && item.customerId > 0 &&
        Number.isSafeInteger(item.scheduleId) && item.scheduleId > 0)));
}

function scheduleDetail(value: TelephonyScheduleDetail): TelephonyScheduleDetail {
  if (
    !value ||
    !Number.isSafeInteger(value.id) ||
    value.id <= 0 ||
    !value.customer ||
    !Number.isSafeInteger(value.customer.id) ||
    typeof value.customer.name !== "string" ||
    (value.campaign !== null &&
      (!value.campaign ||
        !Number.isSafeInteger(value.campaign.id) ||
        (value.campaign.name !== null && typeof value.campaign.name !== "string"))) ||
    (value.scheduledAt !== null &&
      (typeof value.scheduledAt !== "string" ||
        civilScheduleValue(value.scheduledAt) !== value.scheduledAt)) ||
    (value.operatorId !== null &&
      (!Number.isSafeInteger(value.operatorId) || value.operatorId <= 0)) ||
    (value.operatorName !== null && typeof value.operatorName !== "string") ||
    typeof value.version !== "string" ||
    !value.version ||
    typeof value.editable !== "boolean" ||
    (value.blockedReason !== null && typeof value.blockedReason !== "string") ||
    !value.capabilities ||
    typeof value.capabilities.priority !== "boolean" ||
    typeof value.capabilities.validity !== "boolean"
  )
    throw new Error("Resposta inválida do agendamento.");
  return value;
}

export class TelephonyMonitorService extends ApiClient {
  public async createSchedule(
    instance: string,
    customerId: number,
    schedule: { campaignId: number; operatorId: number; scheduledAt: string; repurchase?: RepurchaseConfirmation },
    signal: AbortSignal,
  ): Promise<void> {
    const config: Partial<AuthRequestConfig> = { signal, skipAuthRefresh: true };
    const response = await this.ax.post<{ data: { scheduleId: number } }>(
      `/api/customers/monitor/telephony/schedules/customers/${customerId}`,
      schedule,
      { ...config, headers: { "x-crm-instance": instance } },
    );
    const id = response.data?.data?.scheduleId;
    if (!Number.isSafeInteger(id) || id <= 0)
      throw new Error("Não foi possível confirmar o agendamento.");
  }

  public async scheduleBatchOptions(instance: string, signal: AbortSignal): Promise<BatchOptions> {
    const response = await this.ax.get<{ data: BatchOptions }>(`${batchPath}/options`, {
      ...batchConfig(instance, signal), params: { includeTemporary: 1 },
    });
    return response.data.data;
  }

  public async temporaryScheduleReviews(instance: string, after: number, signal: AbortSignal): Promise<TemporaryReviews> {
    const response = await this.ax.get<{ data: TemporaryReviews }>(
      `${batchPath}/review`, { ...batchConfig(instance, signal), params: { after } },
    );
    return response.data.data;
  }

  public async scheduleBatchOperators(
    instance: string, params: { search: string; page: number; pageSize: number; reschedule?: boolean }, signal: AbortSignal,
  ): Promise<TelephonyLookupResult> {
    const response = await this.ax.post<{ data: TelephonyLookupResult }>(
      "/api/customers/monitor/telephony/schedules/create-options", { ...params, kind: "operators" }, batchConfig(instance, signal),
    );
    return response.data.data;
  }

  public async previewScheduleBatch(instance: string, selection: BatchSelection, signal: AbortSignal): Promise<BatchPreview> {
    const { data: { data } } = await this.ax.post<{ data: BatchPreview }>(
      `${batchPath}/preview`, selection, batchConfig(instance, signal),
    );
    if (!data || !Array.isArray(data.items) || !sameIds(data.items, selection) ||
      typeof data.operationId !== "string" ||
      (data.version !== null && !/^[a-f0-9]{64}$/.test(data.version)) ||
      !data.items.every(item => typeof item.name === "string" &&
        (item.reason === null || typeof item.reason === "string")))
      throw new Error("Resposta inválida da prévia do lote.");
    return data;
  }

  public async confirmScheduleBatch(
    instance: string, confirmation: BatchConfirmation, signal: AbortSignal,
  ): Promise<Extract<BatchReceipt, { status: "applied" }>> {
    const config: Partial<AuthRequestConfig> = { ...batchConfig(instance, signal), skipAuthRefresh: true };
    const { data: { data } } = await this.ax.post<{ data: BatchReceipt }>(`${batchPath}/confirm`, confirmation, config);
    if (!validBatchReceipt(data, confirmation.operationId) || data.status !== "applied" ||
      !sameIds(data.items, confirmation)) throw new Error("Não foi possível validar o comprovante.");
    return data;
  }

  public async scheduleBatchReceipt(instance: string, id: string, signal: AbortSignal): Promise<BatchReceipt> {
    const { data: { data } } = await this.ax.get<{ data: BatchReceipt }>(
      `${batchPath}/operations/${encodeURIComponent(id)}`, batchConfig(instance, signal),
    );
    if (!validBatchReceipt(data, id)) throw new Error("Resposta inválida do comprovante.");
    return data;
  }

  public async schedule(
    id: number,
    signal: AbortSignal,
    scope: ScheduleScope = "monitor",
  ): Promise<TelephonyScheduleDetail> {
    const response = await this.ax.get<{ data: TelephonyScheduleDetail }>(schedulePath(id, scope), { signal });
    const detail = scheduleDetail(response.data.data);
    if (detail.id !== id) throw new Error("Resposta de outro agendamento.");
    return detail;
  }

  public async scheduleOperators(
    id: number,
    params: { search: string; page: number; pageSize: number },
    signal: AbortSignal,
  ): Promise<TelephonyLookupResult> {
    const response = await this.ax.get<{ data: TelephonyLookupResult }>(
      `/api/customers/monitor/telephony/schedules/${id}/operators`,
      { params, signal },
    );
    const result = response.data.data;
    if (
      !result ||
      !Array.isArray(result.items) ||
      !Number.isSafeInteger(result.totalCount) ||
      result.totalCount < 0 ||
      !result.items.every(
        (item) =>
          typeof item.id === "string" &&
          /^[1-9]\d*$/.test(item.id) &&
          Number.isSafeInteger(Number(item.id)) &&
          typeof item.label === "string",
      )
    )
      throw new Error("Resposta inválida dos operadores elegíveis.");
    return result;
  }

  public async updateSchedule(
    id: number,
    patch: TelephonySchedulePatch,
    signal: AbortSignal,
    scope: ScheduleScope = "monitor",
  ): Promise<TelephonyScheduleSaveResult> {
    // A mutation is never automatically repeated, even by the 401 interceptor.
    const config: Partial<AuthRequestConfig> = { signal, skipAuthRefresh: true };
    const response = await this.ax.patch<TelephonyScheduleSaveResult>(
      schedulePath(id, scope),
      patch,
      config,
    );
    const result = response.data;
    if (
      !result ||
      !["applied", "replayed"].includes(result.status) ||
      result.operationId !== patch.operationId ||
      scheduleDetail(result.data).id !== id
    )
      throw new Error("Não foi possível confirmar a gravação do agendamento.");
    return result;
  }

  public async scheduleReceipt(
    id: number,
    operationId: string,
    signal: AbortSignal,
    scope: ScheduleScope = "monitor",
  ): Promise<TelephonyScheduleReceipt> {
    const response = await this.ax.get<{ data: TelephonyScheduleReceipt }>(
      `${schedulePath(id, scope)}/operations/${encodeURIComponent(operationId)}`,
      { signal },
    );
    const result = response.data.data;
    if (
      !result ||
      (result.status !== "not_confirmed" &&
        (result.status !== "applied" ||
          (result.detail !== undefined && scheduleDetail(result.detail).id !== id)))
    )
      throw new Error("Resposta inválida da verificação de gravação.");
    return result;
  }

  public async search(
    params: { page: number; pageSize: number; filters: TelephonyMonitorFilters },
    signal: AbortSignal,
  ): Promise<TelephonyMonitorResult> {
    const response = await this.ax.post<{ data: TelephonyMonitorResult }>(
      "/api/customers/monitor/telephony/search",
      { ...params, filters: telephonyApiFilters(params.filters) },
      { signal },
    );
    const result = response.data.data;
    if (
      !result ||
      !Array.isArray(result.items) ||
      !Number.isSafeInteger(result.totalCount) ||
      result.totalCount < 0 ||
      !result.summary ||
      !Number.isSafeInteger(result.summary.customerCount) ||
      result.summary.customerCount < 0 ||
      (result.summary.overdueCount !== null &&
        (!Number.isSafeInteger(result.summary.overdueCount) || result.summary.overdueCount < 0))
    )
      throw new Error("Resposta inválida da monitoria de telefonia.");
    return result;
  }

  public options(params: TelephonyLookupParams, signal: AbortSignal): Promise<TelephonyLookupResult> {
    return this.loadOptions("/api/customers/monitor/telephony/options", params, signal);
  }

  public async queueConsultations(
    instance: string,
    before: string | null,
    signal: AbortSignal,
  ): Promise<TelephonyConsultationPage> {
    const response = await this.ax.get<{ data: TelephonyConsultationPage }>(
      "/api/customers/monitor/telephony/queue-consultations",
      {
        params: before === null ? undefined : { before },
        headers: { "x-crm-instance": instance },
        signal,
      },
    );
    const page = response.data.data;
    if (
      !page ||
      !Array.isArray(page.items) ||
      !page.items.every((item) =>
        typeof item?.id === "string" &&
        typeof item.at === "string" &&
        Number.isFinite(Date.parse(item.at)) &&
        ["monitor", "attendance", "next-dial"].includes(item.source) &&
        Number.isSafeInteger(item.actorId) &&
        Number.isSafeInteger(item.resultCount) &&
        item.resultCount >= 0 &&
        Array.isArray(item.filterKinds) &&
        item.filterKinds.every((kind) => typeof kind === "string"),
      ) ||
      (page.next !== null && (typeof page.next !== "string" || !page.next))
    )
      throw new Error("Resposta inválida do histórico de consultas.");
    return page;
  }

  public scheduleCreationOptions(
    kind: "campaigns" | "operators",
    params: { search: string; page: number; pageSize: number },
    signal: AbortSignal,
  ): Promise<TelephonyLookupResult> {
    return this.loadOptions("/api/customers/monitor/telephony/schedules/create-options", { ...params, kind }, signal);
  }

  private async loadOptions(
    path: string,
    params: TelephonyLookupParams,
    signal: AbortSignal,
  ): Promise<TelephonyLookupResult> {
    const response = await this.ax.post<{ data: TelephonyLookupResult }>(
      path,
      params,
      { signal },
    );
    const result = response.data.data;
    if (
      !result ||
      !Array.isArray(result.items) ||
      !Number.isSafeInteger(result.totalCount) ||
      result.totalCount < 0 ||
      !result.items.every((item) => typeof item.id === "string" && typeof item.label === "string")
    )
      throw new Error("Resposta inválida das opções de filtro.");
    return result;
  }
}

const telephonyMonitorService = new TelephonyMonitorService(
  process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002",
);
export default telephonyMonitorService;
