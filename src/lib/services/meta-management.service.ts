import type { AxiosRequestConfig } from "axios";
import ApiClient from "@/lib/sdk-local/api-client";
import type { TemplateVariableSource } from "@/lib/utils/message-variables";

export interface MetaChannel {
  clientId: number;
  name: string;
  phone: string | null;
  managementMode?: "pricing-only";
  templateCreationEnabled?: boolean;
}

export interface MetaCostEstimateRow {
  category: string;
  paidMessages: number;
  freeMessages: number;
  estimateCents: number;
}

export interface MetaOperatorBudget {
  operatorId: number;
  name: string;
  active: boolean;
  budgetCents: number | null;
  spentCents: number;
  paidMessages: number;
  unpricedMessages: number;
}

export interface MetaCosts {
  month: string;
  timeZone: string;
  estimate: {
    currency: "BRL";
    status: "available" | "unavailable";
    reason: string | null;
    observedMessages: number;
    pricedMessages: number;
    channelCount: number;
    totalCents: number;
    unpricedMessages: number;
    unclassifiedMessages: number;
    withoutOperatorCents: number;
    withoutOperatorMessages: number;
    rows: MetaCostEstimateRow[];
  };
  operators: MetaOperatorBudget[];
}

export interface MetaChannelCosts {
  month: string;
  timeZone: string;
  report: {
    currency: string | null;
    totalCost: number | null;
    totalVolume: number;
    buckets: { category: string; pricingType: string; cost: number | null; volume: number }[];
  } | null;
}

export interface MetaNumber extends MetaChannel {
  verifiedName: string | null;
  status: string | null;
  qualityRating: string | null;
}

export interface MetaTemplate {
  id: string;
  name: string;
  language: string;
  category: string;
  status: string;
  body: string | null;
  rejectionReason: string | null;
  variableSources?: TemplateVariableSource[];
  variableSourcesSaved?: boolean;
}

export interface CreateMetaTemplate {
  name: string;
  language: string;
  category: "UTILITY" | "MARKETING";
  body: string;
  examples: string[];
  variableSources?: TemplateVariableSource[];
}

export interface MetaProfile {
  about: string | null;
  description: string | null;
  email: string | null;
  address: string | null;
  websites: string[];
  vertical: string | null;
  photoUrl: string | null;
}

export type MetaProfilePatch = Partial<Omit<MetaProfile, "photoUrl">>;

const client = new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005");
const base = "/api/whatsapp/meta";

function channelPath(clientId: number) {
  return `${base}/channels/${clientId}`;
}

function mutationConfig(token: string, signal: AbortSignal) {
  // Bind each write to its initiating session, including on a tenant switch.
  return {
    headers: { Authorization: `Bearer ${token}` },
    signal,
    skipAuthInjection: true,
    skipAuthRefresh: true,
  } satisfies AxiosRequestConfig & { skipAuthInjection: boolean; skipAuthRefresh: boolean };
}

export const metaManagementService = {
  async getCosts(month: string, signal: AbortSignal) {
    const { data } = await client.ax.get<MetaCosts>(`${base}/costs`, { params: { month }, signal });
    return data;
  },
  async getChannelCosts(clientId: number, month: string, signal: AbortSignal) {
    const { data } = await client.ax.get<MetaChannelCosts>(
      `${channelPath(clientId)}/costs`,
      { params: { month }, signal },
    );
    return data;
  },
  async setOperatorBudget(
    operatorId: number,
    month: string,
    budgetCents: number | null,
    token: string,
    signal: AbortSignal,
  ) {
    const { data } = await client.ax.put<{ budgetCents: number | null }>(
      `${base}/budgets/${operatorId}`,
      { budgetCents },
      { ...mutationConfig(token, signal), params: { month } },
    );
    return data;
  },
  async listChannels(signal: AbortSignal) {
    const { data } = await client.ax.get<{ channels: MetaChannel[] }>(`${base}/channels`, { signal });
    return data.channels;
  },
  async listTemplates(
    clientId: number,
    params: { after?: string; status?: string; language?: string },
    signal: AbortSignal,
  ) {
    const { data } = await client.ax.get<{ templates: MetaTemplate[]; nextCursor: string | null }>(
      `${channelPath(clientId)}/templates`,
      { params, signal },
    );
    return data;
  },
  async createTemplate(clientId: number, input: CreateMetaTemplate, token: string, signal: AbortSignal) {
    const { data } = await client.ax.post<{ template: MetaTemplate }>(
      `${channelPath(clientId)}/templates`,
      input,
      mutationConfig(token, signal),
    );
    return data.template;
  },
  async getNumber(clientId: number, signal: AbortSignal) {
    const { data } = await client.ax.get<{ number: MetaNumber }>(
      `${channelPath(clientId)}/number`,
      { signal },
    );
    return data.number;
  },
  async getProfile(clientId: number, signal: AbortSignal) {
    const { data } = await client.ax.get<{ profile: MetaProfile }>(
      `${base}/numbers/${clientId}/profile`,
      { signal },
    );
    return data.profile;
  },
  async updateProfile(clientId: number, input: MetaProfilePatch, token: string, signal: AbortSignal) {
    const { data } = await client.ax.patch<{ profile: MetaProfile }>(
      `${base}/numbers/${clientId}/profile`,
      input,
      mutationConfig(token, signal),
    );
    return data.profile;
  },
  async updatePhoto(clientId: number, photo: File, token: string, signal: AbortSignal) {
    const input = new FormData();
    input.append("photo", photo);
    const config = mutationConfig(token, signal);
    const { data } = await client.ax.post<{ profile: MetaProfile }>(
      `${base}/numbers/${clientId}/photo`,
      input,
      { ...config, headers: { ...config.headers, "Content-Type": "multipart/form-data" } },
    );
    return data.profile;
  },
};
