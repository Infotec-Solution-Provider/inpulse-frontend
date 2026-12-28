import ApiClient from "@/lib/sdk-local/api-client";

export type RepurchaseMode = "BLOCK" | "REQUEST" | "ALLOW";
export type Decision = "APPROVED" | "REJECTED";
export type RequestStatus = "PENDING" | Decision | "EXPIRED";
export type RequestFilter = RequestStatus | "ALL";
export type RepurchaseItem = {
  id: number;
  customerId: number;
  customerName: string;
  operatorName: string;
  requesterName: string;
  deciderName: string | null;
  requestedAt: string;
  scheduledAt: string;
  dueDate: string;
  lastPurchase: string;
  periodDays: number;
  reason: string | null;
  decisionReason: string | null;
  decidedAt: string | null;
  source: "PHONE" | "EDIT" | "WHATSAPP" | "CREATE" | "BATCH" | "CAMPAIGN";
  status: RequestStatus;
};
export type RepurchaseList = {
  enabled: boolean;
  canManage: boolean;
  mode: RepurchaseMode;
  pendingCount: number;
  total: number;
  items: RepurchaseItem[];
};
export type RepurchaseSummary = Pick<RepurchaseList, "enabled" | "canManage" | "pendingCount"> & {
  mode?: RepurchaseMode;
  latestPendingId: number;
  latestDecision: {
    id: number;
    status: Decision;
    customerName: string;
    decidedAt: string;
  } | null;
};

const path = "/api/customers/repurchase";
export const repurchasePageSize = 30;
export const refreshRepurchase = "inpulse:repurchase-refresh";
export const repurchaseChanged = "inpulse:repurchase-changed";
const config = (instance: string, signal?: AbortSignal) => ({
  headers: { "x-crm-instance": instance }, signal,
});

export class RepurchaseService extends ApiClient {
  async list(instance: string, status: RequestFilter, page: number, signal: AbortSignal) {
    const response = await this.ax.get<{ data: RepurchaseList }>(path, {
      ...config(instance, signal), params: { status, page, limit: repurchasePageSize },
    });
    return response.data.data;
  }

  async summary(instance: string, signal: AbortSignal) {
    const response = await this.ax.get<{ data: RepurchaseSummary }>(`${path}/summary`, config(instance, signal));
    return response.data.data;
  }

  async setMode(instance: string, mode: RepurchaseMode) {
    const response = await this.ax.put<{ data: { mode: RepurchaseMode } }>(
      `${path}/settings`, { mode }, config(instance),
    );
    if (response.data?.data?.mode !== mode) throw new Error("Atualize a tela para conferir se a regra foi salva.");
  }

  async decide(instance: string, id: number, decision: Decision, reason: string) {
    const response = await this.ax.post<{ data: { id: number; status: RequestStatus } }>(
      `${path}/${id}/decision`,
      { decision, ...(reason.trim() ? { reason: reason.trim() } : {}) },
      config(instance),
    );
    const result = response.data?.data;
    if (result?.id !== id || result.status !== decision) {
      throw new Error(result?.status === "EXPIRED"
        ? "A solicitação venceu e o agendamento não foi efetuado."
        : "Atualize a lista para conferir a decisão.");
    }
  }
}

export const repurchaseService = new RepurchaseService(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002");
