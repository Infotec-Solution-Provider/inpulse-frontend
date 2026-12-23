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

export type MetaButton = (
  | { type: "QUICK_REPLY"; text: string }
  | { type: "URL"; text: string; url: string; example?: string }
  | { type: "PHONE_NUMBER"; text: string; phone_number: string }
  | { type: "FLOW"; text: string; flow_id: string; flow_action: "navigate" | "data_exchange"; navigate_screen?: string }
) & { index?: number };

export interface MetaCard {
  format: "IMAGE" | "VIDEO";
  body: string;
  buttons: MetaButton[];
}

export type MetaCardInput = MetaCard & { handle: string };
export type PublishedMetaFlow = { id: string; name: string; status: string };
export interface MetaFlowInputField {
  key: string;
  label: string;
  kind: "text" | "number" | "email" | "phone" | "textarea";
  required: boolean;
}
export interface MetaFlowInput {
  name: string;
  category: "APPOINTMENT_BOOKING" | "LEAD_GENERATION" | "CONTACT_US" | "OTHER";
  screens: { title: string; fields: MetaFlowInputField[] }[];
}

export type MetaDestination =
  | { type: "normal" | "record" | "origin" }
  | { type: "sector"; sectorId: number }
  | { type: "bot"; sectorId: number; botId: number };

export interface MetaFlowField {
  key: string;
  label: string;
  operator: boolean;
  ai: boolean;
  bot: boolean;
  crm?: string;
  equals?: string;
  sectorId?: number;
}

export interface MetaReplyRules {
  fallback: MetaDestination;
  buttons: { index: number; cardIndex?: number; target: MetaDestination }[];
  fields?: MetaFlowField[];
}

export interface MetaReplyOptions {
  rules: MetaReplyRules;
  sectors: { id: number; name: string }[];
  bots: { id: number; name: string; sectorId: number }[];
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
  localArchivedAt?: string | null;
  metaArchivedAt?: string | null;
  buttons?: MetaButton[];
  cards?: MetaCard[];
}

export type MetaTemplateView = "active" | "archived";
export type MetaTemplateAction = "archive-local" | "restore-local" | "archive-meta" | "restore-meta" | "delete";

export interface MetaTemplateImpact {
  accountId: string;
  channels: { id: number; name: string; phone: string | null }[];
  confirmed: string[];
  possible: string[];
  confirmation: string;
}

type TemplateActionInput = Pick<MetaTemplate, "name" | "language"> & { action: MetaTemplateAction };

export interface CreateMetaTemplate {
  name: string;
  language: string;
  category: "UTILITY" | "MARKETING";
  body: string;
  examples: string[];
  variableSources?: TemplateVariableSource[];
  buttons?: MetaButton[];
  cards?: MetaCardInput[];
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
    params: { view: MetaTemplateView; after?: string; status?: string; language?: string },
    signal: AbortSignal,
  ) {
    const { data } = await client.ax.get<{ templates: MetaTemplate[]; nextCursor: string | null }>(
      `${channelPath(clientId)}/templates`,
      { params, signal },
    );
    return data;
  },
  async previewTemplateAction(
    clientId: number,
    templateId: string,
    input: TemplateActionInput,
    token: string,
    signal: AbortSignal,
  ) {
    const { data } = await client.ax.post<MetaTemplateImpact>(
      `${channelPath(clientId)}/templates/${encodeURIComponent(templateId)}/preview`,
      input,
      mutationConfig(token, signal),
    );
    return data;
  },
  async listPublishedFlows(clientId: number, token: string, signal: AbortSignal) {
    const { data } = await client.ax.get<{ flows: PublishedMetaFlow[] }>(
      `${channelPath(clientId)}/flows`, mutationConfig(token, signal),
    );
    return data.flows.filter(flow => flow.status === "PUBLISHED");
  },
  async publishFlow(clientId: number, input: MetaFlowInput, token: string, signal: AbortSignal) {
    const { data } = await client.ax.post<{ id: string; status: "PUBLISHED" }>(
      `${channelPath(clientId)}/flows`, input, mutationConfig(token, signal),
    );
    if (data?.status !== "PUBLISHED" || !data.id) throw new Error("Publicação não confirmada. Confira o formulário na Meta antes de tentar novamente.");
    return data;
  },
  async uploadTemplateMedia(clientId: number, media: File, token: string, signal: AbortSignal) {
    const input = new FormData();
    input.append("media", media);
    const config = mutationConfig(token, signal);
    const { data } = await client.ax.post<{ handle: string }>(
      `${channelPath(clientId)}/template-media`, input,
      { ...config, headers: { ...config.headers, "Content-Type": "multipart/form-data" } },
    );
    if (!data?.handle) throw new Error("A Meta não confirmou a referência da mídia.");
    return data.handle;
  },
  async getTemplateReplies(clientId: number, template: MetaTemplate, token: string, signal: AbortSignal) {
    const { id, name, language } = template;
    const { data } = await client.ax.get<MetaReplyOptions>(
      `${channelPath(clientId)}/templates/${encodeURIComponent(id)}/replies`,
      { ...mutationConfig(token, signal), params: { name, language } },
    );
    return data;
  },
  async saveTemplateReplies(clientId: number, template: MetaTemplate, rules: MetaReplyRules, token: string, signal: AbortSignal) {
    const { id, name, language } = template;
    const { data } = await client.ax.put<{ success: true }>(
      `${channelPath(clientId)}/templates/${encodeURIComponent(id)}/replies`,
      { name, language, rules },
      mutationConfig(token, signal),
    );
    if (data?.success !== true) throw new Error("Não foi possível confirmar as regras de resposta.");
  },
  async applyTemplateAction(
    clientId: number,
    templateId: string,
    input: TemplateActionInput & { confirmation: string; acceptPossible: boolean },
    token: string,
    signal: AbortSignal,
  ) {
    const { data } = await client.ax.post<{ success: true }>(
      `${channelPath(clientId)}/templates/${encodeURIComponent(templateId)}/apply`,
      input,
      mutationConfig(token, signal),
    );
    if (data?.success !== true) throw new Error("Não foi possível confirmar a alteração. Consulte a situação atual do template.");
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
