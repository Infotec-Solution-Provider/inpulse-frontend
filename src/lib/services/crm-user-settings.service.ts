import ApiClient from "@/lib/sdk-local/api-client";
import { crmMutationConfig, type CrmRequestContext } from "@/lib/sdk-local/crm-request-context";

const users = new ApiClient(process.env.NEXT_PUBLIC_USERS_URL || "http://localhost:8001");
const customers = new ApiClient(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002");
const marketing = new ApiClient(process.env.NEXT_PUBLIC_MARKETING_URL || "http://localhost:8007");

const registrationPath = (userId: number) => `/api/crm/user-registration/${userId}`;
const emailPath = (userId: number) => `/api/marketing/email/operators/${userId}`;

export interface OperatorFilters {
  ddd: number[];
  states: string[];
  version: string;
  available: { ddd: boolean; states: boolean };
}

export interface OperatorEmailAccount {
  version: number;
  fromEmail: string;
  fromName: string | null;
  host: string;
  port: number;
  username: string | null;
  active: boolean;
  hasPassword: boolean;
}

export type OperatorEmailAccountChange = Omit<OperatorEmailAccount, "version" | "hasPassword"> & {
  expectedVersion: number;
  password?: string;
};

export interface OperatorEmailProfile {
  signature: string | null;
  typeIds: number[];
}

export interface OperatorEmailSnapshot extends OperatorEmailProfile {
  mode: "GENERAL" | "INDIVIDUAL" | null;
  account: OperatorEmailAccount | null;
  signatureSupported: boolean;
  typesSupported: boolean;
  types: { id: number; description: string }[];
}

export type OperatorHistoryView = "outbound" | "receptive" | "agenda";
export interface OperatorHistoryFilters {
  from?: string;
  to?: string;
  customerActive?: "all" | "active" | "inactive";
  customerException?: "all" | "with" | "without";
}

export interface OperatorHistoryItem {
  id: number | string;
  customerId: number | null;
  customerName: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  scheduledAt?: string | null;
  campaignId?: number | null;
  campaignName?: string | null;
  resultAt?: string | null;
  resultName?: string | null;
  phones?: string[];
  dialedPhone?: string | null;
  receivedAt?: string | null;
  phone?: string | null;
  exceeded?: boolean | null;
  exceededTime?: number | string | null;
  action?: string | null;
}

export interface OperatorHistoryPage {
  view: OperatorHistoryView;
  items: OperatorHistoryItem[];
  totalCount: number;
  page: number;
  pageSize: number;
}

type Data<T> = { data: T };

export type OperatorAccess = {
  date: string | null;
  status: "pending" | "none" | "valid" | "expired" | "exempt";
  version: string;
};

export type OperatorAccessChange = Pick<OperatorAccess, "date" | "version"> & {
  action: "confirm" | "set" | "clear";
};

const crmUserSettings = {
  async getAccess(userId: number, context: CrmRequestContext, signal: AbortSignal) {
    const response = await users.ax.get<Data<OperatorAccess>>(
      `${registrationPath(userId)}/access`,
      {
        ...crmMutationConfig(context),
        signal,
      },
    );
    return response.data.data;
  },
  async saveAccess(userId: number, change: OperatorAccessChange, context: CrmRequestContext) {
    const response = await users.ax.put<Data<OperatorAccess>>(
      `${registrationPath(userId)}/access`,
      change,
      crmMutationConfig(context),
    );
    return response.data.data;
  },
  async getFilters(userId: number, context: CrmRequestContext, signal: AbortSignal) {
    return (
      await users.ax.get<Data<OperatorFilters>>(`${registrationPath(userId)}/filters`, {
        ...crmMutationConfig(context),
        signal,
      })
    ).data.data;
  },
  async saveFilters(
    userId: number,
    changes: Partial<Pick<OperatorFilters, "ddd" | "states">>,
    version: string,
    context: CrmRequestContext,
  ) {
    return (
      await users.ax.patch<Data<OperatorFilters>>(
        `${registrationPath(userId)}/filters`,
        { changes, version },
        crmMutationConfig(context),
      )
    ).data.data;
  },
  async getEmail(userId: number, context: CrmRequestContext, signal: AbortSignal) {
    return (
      await marketing.ax.get<OperatorEmailSnapshot>(emailPath(userId), {
        ...crmMutationConfig(context),
        signal,
      })
    ).data;
  },
  async saveEmailAccount(
    userId: number,
    changes: OperatorEmailAccountChange,
    context: CrmRequestContext,
  ) {
    return (
      await marketing.ax.put<Pick<OperatorEmailSnapshot, "mode" | "account">>(
        `${emailPath(userId)}/account`,
        changes,
        crmMutationConfig(context),
      )
    ).data;
  },
  async saveEmailProfile(
    userId: number,
    changes: Partial<OperatorEmailProfile>,
    expected: Partial<OperatorEmailProfile>,
    context: CrmRequestContext,
  ) {
    return (
      await marketing.ax.put<Omit<OperatorEmailSnapshot, "mode" | "account">>(
        `${emailPath(userId)}/profile`,
        { ...changes, expected },
        crmMutationConfig(context),
      )
    ).data;
  },
  async history(
    userId: number,
    view: OperatorHistoryView,
    page: number,
    pageSize: number,
    filters: OperatorHistoryFilters,
    context: CrmRequestContext,
    signal: AbortSignal,
  ) {
    return (
      await customers.ax.post<Data<OperatorHistoryPage>>(
        `/api/customers/users/${userId}/history/search`,
        { view, page, pageSize, filters },
        { ...crmMutationConfig(context), signal },
      )
    ).data.data;
  },
};

export default crmUserSettings;
