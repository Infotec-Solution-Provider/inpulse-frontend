import axios from "axios";
import { crmMutationConfig, type CrmRequestContext } from "@/lib/sdk-local/crm-request-context";

export type CallPriority = "supervisor" | "high" | "normal";
export type OperatorStatus = "available" | "paused" | "in-call" | "pending" | "unavailable";
export type CallOrderResult = {
  referenceAt: string;
  operators: Array<{
    id: number;
    name: string;
    status: OperatorStatus;
    pauseReason: string | null;
    inProgress: { scheduleId: number; customer: string; campaign: string } | null;
    rows: Array<{
      scheduleId: number;
      priority: CallPriority;
      campaign: string;
      customer: string;
      phone: string;
    }>;
  }>;
};

const customersUrl = process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002";

export async function getCallOrderReport(
  context: CrmRequestContext,
  filters: { operator: number | "all"; campaign?: number; priority?: CallPriority },
  signal: AbortSignal,
) {
  const response = await axios.get<{ data: CallOrderResult }>(
    customersUrl + "/api/customers/schedules/telephony/call-order",
    { ...crmMutationConfig(context), params: filters, signal },
  );
  return response.data.data;
}

export async function getCallOrderCampaigns(context: CrmRequestContext, signal: AbortSignal) {
  const response = await axios.get<{ data: { CODIGO: number; NOME: string | null }[] }>(
    customersUrl + "/api/customers/campaigns", { ...crmMutationConfig(context), signal },
  );
  return response.data.data.map(row => ({
    id: row.CODIGO,
    label: row.NOME?.trim() || "Campanha " + row.CODIGO,
  }));
}
