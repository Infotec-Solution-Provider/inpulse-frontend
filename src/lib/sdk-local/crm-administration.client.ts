import ApiClient from "./api-client";
import type { TransferCommands, TransferReplies } from "./schedule-transfers";
import type { CustomerFilters, CustomerPage } from "../components/advanced-customer-picker";
import type { LoadCatalog, LookupKind } from "../components/advanced-customer-picker/model";
import { crmMutationConfig, type CrmRequestContext } from "./crm-request-context";
export interface AdminOption {
  id: number;
  name: string;
  active?: string;
}
interface CustomerSummary {
  operatorName?: string | null;
  tradeName?: string | null;
  city?: string | null;
  state?: string | null;
  erp?: string | null;
  active?: string | null;
}
export type PickerScope =
  | { mode: "release"; operatorId?: number; campaignId?: number }
  | { mode: "blocks"; campaignId?: number }
  | ({ mode: "no-action" } & Pick<NoActionFilters, "from" | "to" | "erp" | "name">);
export interface AdminCustomer extends CustomerSummary {
  id: number;
  name: string;
  operatorId: number | null;
  campaignId: number | null;
  campaignName?: string | null;
}
export interface BlockRequest extends CustomerSummary {
  resultName?: string | null;
  id: number;
  blocked: string;
  createdAt: string;
  scheduleId: number;
  customerId: number;
  customerName: string;
  campaignId: number;
  campaignName: string | null;
  result: number | null;
}
export interface AdminPage<T> {
  items: T[];
  hasMore: boolean;
  nextAfter: number | null;
}
export type AdminRow = Record<string, string | number | null>;
export type BlockDecision = "approve" | "reject";
export interface BlockChange {
  customerId: number;
  customerName: string;
  beforeActive: string;
  afterActive: string;
}

export interface AdminPreview {
  campaigns?: AdminOption[];
  mode?: "transfer" | "release";
  customerIds?: number[];
  source?: number;
  destination?: number;
  version?: string | null;
  executionAvailable: boolean;
  blockedReason: string | null;
  scope?: string;
  preserved?: string[];
  snapshot?: {
    customers: AdminRow[];
    schedules: AdminRow[];
    loyalties: AdminRow[];
    operators: AdminRow[];
  };
  effects: {
    customers?: AdminRow[];
    schedules?: AdminRow[] | string;
    loyalties?: AdminRow[];
    changes?: BlockChange[];
  };
  items?: BlockRequest[];
  decision?: BlockDecision;
}
export interface TransferRequest {
  operationId: string;
  version: string;
  source: number;
  destination: number;
  customerIds: number[];
}
export interface AdminReceipt {
  operationId: string;
  status: "applied" | "unconfirmed";
  transferId?: number;
  actorId?: number;
  createdAt?: string;
  message?: string;
}
interface AdminConfirmation {
  operationId: string;
  version: string;
}
export type AdminDecisionReceipt =
  | { operationId: string; status: "applied"; affected: number }
  | { operationId: string; status: "unconfirmed" };
export interface TransferHistory {
  id: number;
  actorName?: string | null;
  occurredAt: string;
  actorId: number;
  sourceId: number;
  sourceName: string | null;
  destinationId: number;
  destinationName: string | null;
}
export interface NoActionFilters {
  customerIds?: number[];
  customerId?: number;
  erp?: string;
  name?: string;
  from?: string;
  to?: string;
}
export interface NoActionCustomer {
  campaignName?: string | null;
  id: number;
  name: string;
  erp: string | null;
  campaignId: number | null;
  scheduleId: number;
  operatorId: number;
  operatorName: string;
  resultId: number;
  resultName: string;
  scheduledAt: string | null;
  resultAt: string | null;
}
export interface NoActionPreview {
  items: (NoActionCustomer & { pendingCount: number; inProgress: boolean })[];
  version: string | null;
  blocker: "IN_PROGRESS" | "SCHEMA" | "TRIGGERS" | null;
}
export interface NoActionConfirmation {
  operationId: string;
  version: string;
  reason: string;
  customerIds: number[];
}
export type NoActionReceipt = {
  status: "applied";
  operationId: string;
  customerIds: number[];
  reason: string;
  createdAt: string;
} | {
  status: "unconfirmed";
  operationId: string;
};
const noActionPath = "/api/crm-administration/no-action";
/** Credentials and tenant are immutable. No retry or session refresh for administration commands. */
export default class CrmAdministrationClient extends ApiClient {
  private readonly context: Readonly<CrmRequestContext>;
  constructor(baseURL: string, context: CrmRequestContext) {
    super(baseURL);
    this.context = Object.freeze({ ...context });
  }
  private config() {
    return crmMutationConfig(this.context);
  }
  async customerPicker(
    scope: PickerScope,
    filters: CustomerFilters,
    page: number,
  ): Promise<CustomerPage> {
    return (
      await this.ax.post(
        "/api/crm-administration/customer-picker",
        { ...scope, filters, page },
        this.config(),
      )
    ).data.data;
  }
  async scheduleTransfer<T extends TransferCommands[keyof TransferCommands]>(
    command: T,
  ): Promise<TransferReplies[T["action"]]> {
    const { data } = await this.ax.post(
      "/api/crm-administration/schedule-transfers",
      command,
      this.config(),
    );
    return data.data;
  }
  async noActionSearch(
    filters: NoActionFilters, after: number,
  ): Promise<{ items: NoActionCustomer[]; nextAfter: number | null }> {
    return (await this.ax.post(noActionPath + "/search", { filters, after }, this.config())).data.data;
  }
  async noActionPreview(filters: NoActionFilters, customerIds: number[]): Promise<NoActionPreview> {
    return (await this.ax.post(noActionPath + "/preview", { filters, customerIds }, this.config())).data.data;
  }
  async noActionConfirm(input: NoActionConfirmation): Promise<NoActionReceipt> {
    return (await this.ax.post(noActionPath + "/confirm", input, this.config())).data.data;
  }
  async noActionReceipt(operationId: string): Promise<NoActionReceipt> {
    return (await this.ax.get(noActionPath + "/operations/" + encodeURIComponent(operationId), this.config())).data.data;
  }
  async options(
    kind: LookupKind,
    search: string,
    activeOnly = false,
    after = 0,
    signal?: AbortSignal,
  ): Promise<AdminPage<AdminOption>> {
    return (
      await this.ax.get(`/api/crm-administration/options/${kind}`, {
        ...this.config(),
        signal,
        params: {
          search,
          ...(after ? { after } : {}),
          ...(kind === "operators" ? { activeOnly: String(activeOnly) } : {}),
        },
      })
    ).data.data;
  }
  readonly customerFilterOptions: LoadCatalog = async (kind, signal) => {
    const options = [];
    let after = 0;
    while (!signal.aborted) {
      const page = await this.options(kind, "", false, after, signal);
      for (const { id, name, active } of page.items) {
        if (!name?.trim() || !Number.isSafeInteger(id) || id <= 0) continue;
        const suffix = kind === "operators" && active === "NAO" ? " (inativo)" : "";
        options.push({ value: String(id), label: name.trim() + suffix });
      }
      if (!page.hasMore) break;
      if (!page.nextAfter || page.nextAfter <= after) throw new Error("Paginação inválida.");
      after = page.nextAfter;
    }
    return options.sort((a, b) => a.label.localeCompare(b.label, "pt-BR", { numeric: true }));
  };
  async customers(filters: Record<string, string | number>): Promise<AdminPage<AdminCustomer>> {
    return (
      await this.ax.get("/api/crm-administration/customers", { ...this.config(), params: filters })
    ).data.data;
  }
  async blocks(filters: Record<string, string | number>): Promise<AdminPage<BlockRequest>> {
    return (
      await this.ax.get("/api/crm-administration/blocks", { ...this.config(), params: filters })
    ).data.data;
  }
  async preview(
    mode: "transfer" | "release",
    input: { customerIds: number[]; source?: number; destination?: number },
  ): Promise<AdminPreview> {
    return (
      await this.ax.post(
        `/api/crm-administration/${mode === "transfer" ? "transfers" : "releases"}/preview`,
        input,
        this.config(),
      )
    ).data.data;
  }
  async blockPreview(requestIds: number[], decision: BlockDecision): Promise<AdminPreview> {
    return (
      await this.ax.post(
        "/api/crm-administration/blocks/preview",
        { requestIds, decision },
        this.config(),
      )
    ).data.data;
  }
  async transfer(input: TransferRequest): Promise<AdminReceipt> {
    return (await this.ax.post("/api/crm-administration/transfers", input, this.config())).data
      .data;
  }
  async receipt(operationId: string): Promise<AdminReceipt> {
    return (
      await this.ax.get(
        `/api/crm-administration/transfers/operations/${encodeURIComponent(operationId)}`,
        this.config(),
      )
    ).data.data;
  }
  async release(input: AdminConfirmation & { customerIds: number[] }): Promise<AdminDecisionReceipt> {
    return (await this.ax.post("/api/crm-administration/releases", input, this.config())).data.data;
  }
  async decideBlock(
    decision: BlockDecision,
    input: AdminConfirmation & { requestIds: number[] },
  ): Promise<AdminDecisionReceipt> {
    return (
      await this.ax.post(`/api/crm-administration/blocks/${decision}`, input, this.config())
    ).data.data;
  }
  async decisionReceipt(mode: "release" | "blocks", operationId: string): Promise<AdminDecisionReceipt> {
    const resource = mode === "release" ? "releases" : "blocks";
    return (
      await this.ax.get(
        `/api/crm-administration/${resource}/operations/${encodeURIComponent(operationId)}`,
        this.config(),
      )
    ).data.data;
  }
  async history(filters: Record<string, string | number>): Promise<AdminPage<TransferHistory>> {
    return (
      await this.ax.get("/api/crm-administration/transfers", { ...this.config(), params: filters })
    ).data.data;
  }
  async historyItems(
    id: number,
    after?: number,
  ): Promise<AdminPage<AdminOption & { campaignId: number | null; campaignName?: string | null }>> {
    return (
      await this.ax.get(`/api/crm-administration/transfers/${id}/items`, {
        ...this.config(),
        params: after ? { after } : {},
      })
    ).data.data;
  }
}
