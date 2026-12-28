import axios, { type AxiosInstance, type AxiosRequestConfig } from "axios";
import type { RepurchaseConfirmation } from "@/lib/components/repurchase-dialog";
export interface CrmGenerationExpected {
  SQL_CAMPANHA: string | null;
  GERADO_LISTA: "SIM" | "NAO" | null;
  alreadyLinkedCount: number;
  eligibleCount: number;
}
export interface CrmGenerationInput {
  operatorId: number;
  scheduledAt: string;
}
export interface CrmGenerationPreview extends CrmGenerationInput {
  scheduleWindow?: {
    enabled: true;
    allowed: boolean;
    reason: string | null;
    nextAt: string | null;
    offsets: number[];
    fallbackCount?: number;
  };
  selectedCount?: number;
  withoutDialablePhoneCount?: number;
  alreadyLinkedInSelectionCount?: number;
  eligibleCount: number;
  batchCount: number;
  alreadyLinkedCount: number;
  limit: number;
  expected: CrmGenerationExpected;
}
export default class CrmCampaignGenerationClient {
  public readonly ax: AxiosInstance;
  constructor(
    baseURL: string,
    private readonly token: string,
    private readonly instance: string,
  ) {
    this.ax = axios.create({ baseURL, timeout: 45_000 });
  }
  private pinned(): AxiosRequestConfig & { skipAuthInjection: true; skipAuthRefresh: true } {
    return {
      headers: { Authorization: `Bearer ${this.token}`, "x-crm-instance": this.instance },
      skipAuthInjection: true,
      skipAuthRefresh: true,
    };
  }
  async preview(id: number, input: CrmGenerationInput) {
    return (
      await this.ax.post<{ data: CrmGenerationPreview }>(
        `/api/crm/campaigns/${encodeURIComponent(id)}/generation-preview`,
        input,
        this.pinned(),
      )
    ).data.data;
  }
  async generate(
    id: number,
    input: CrmGenerationInput & { expectedCount: number; expected: CrmGenerationExpected; repurchase?: RepurchaseConfirmation },
  ) {
    return (
      await this.ax.post<{
        data: { insertedCount: number; GERADO_LISTA: "SIM" | "NAO"; hasMore: boolean };
      }>(`/api/crm/campaigns/${encodeURIComponent(id)}/generate`, input, this.pinned())
    ).data.data;
  }
}
