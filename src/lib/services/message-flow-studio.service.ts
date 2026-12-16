import type { AxiosRequestConfig } from "axios";
import ApiClient from "@/lib/sdk-local/api-client";
import type { WppContactWithCustomer } from "@/lib/sdk-local";

export interface StudioStep {
  stepNumber: number;
  type: string;
  description?: string | null;
  enabled?: boolean;
  nextStepId?: number | null;
  fallbackStepId?: number | null;
  config?: Record<string, unknown> | null;
  connections?: Record<string, unknown> | null;
}
export interface Definition {
  name: string;
  steps: StudioStep[];
}
export interface StudioFlow extends Definition {
  id: number;
  revision: number;
}
export interface ActiveFlow extends Definition {
  source: "library" | "legacy" | "default";
  flowId: number | null;
  revision: number | null;
  fingerprint: string;
}
export interface FlowField {
  path: string;
  label: string;
  type: string;
  optional?: boolean;
}
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export interface StructuralSchema {
  type?: string | string[];
  properties?: Record<string, StructuralSchema | boolean>;
  items?: StructuralSchema | boolean;
  required?: string[];
  enum?: JsonValue[];
  description?: string;
  title?: string;
  additionalProperties?: StructuralSchema | boolean;
}
export interface ResponseContract {
  mode: "example" | "schema";
  schema: StructuralSchema;
}
export type IntegrationBinding =
  | { kind: "literal"; value: string | number | boolean }
  | { kind: "field"; path: string };
export interface IntegrationInput {
  name: string;
  url: string;
  method: "GET" | "POST";
  parameters: Array<{ name: string; required: boolean }>;
  authMode: "none" | "bearer" | "apiKey";
  credential?: string;
}
export interface Integration extends Omit<IntegrationInput, "credential"> {
  id: number;
  enabled: boolean;
  hasCredential: boolean;
}
export type IntegrationUpdate = { name?: string; enabled?: boolean; credential?: string };
export interface IntegrationCatalog {
  available: boolean;
  integrations: Integration[];
}
export type HttpSample = { kind: "response"; value: JsonValue } | { kind: "failure" };
export interface FlowLibrary {
  active: ActiveFlow;
  flows: StudioFlow[];
  stepTypes: string[];
  fieldCatalog?: FlowField[];
  httpIntegrationsAvailable?: boolean;
}
export interface NamedItem {
  memberCount?: number;
  id: number;
  name: string;
}
export interface CatalogBot {
  botId: number;
  channelId: number;
  name: string;
  channelName: string;
  version: number;
  versionId: number;
}
export type BotTrigger =
  | { type: "keyword"; botId: number; keywords: string[] }
  | { type: "manual" | "transfer" | "closed"; botId: number };
export interface BotTriggers {
  revision: number;
  rules: BotTrigger[];
  bots: CatalogBot[];
}
export interface TriggerScenario {
  botId?: number;
  type: BotTrigger["type"];
  channelId: number;
  text?: string;
}
export interface Operator extends NamedItem {
  admin: boolean;
}
export interface Scenario {
  isOnlyAdmin?: boolean;
  customerStatus?: "found" | "not_found" | "ambiguous" | "unavailable";
  customerId?: number;
  loyaltyUserId?: number | null;
  onlineUserIds?: number[];
  pausedUserIds?: number[];
  openChats?: Record<string, number>;
  querySamples?: Record<string, Record<string, unknown>[]>;
  httpSamples?: Record<string, HttpSample>;
}
export interface SimulationInput {
  contactId: number;
  channelId?: number;
  messageBody?: string;
  entryType?: "message" | "call";
  scenario?: Scenario;
}
export interface Simulation {
  status: "assigned" | "indeterminate" | "error";
  destination:
    | { kind: "user" | "wallet" | "admin"; id: number | null; name: string }
    | { kind: "bot"; id: number; name: string; version: number }
    | null;
  trace: { stepNumber: number; type: string; reason: string; nextStepNumber: number | null }[];
  reason: string;
  observedAt: string;
}
export type StudioContact = Pick<WppContactWithCustomer, "id" | "name" | "phone" | "customerId">;
const client = new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005");

function session(token: string, signal: AbortSignal) {
  return {
    headers: { Authorization: "Bearer " + token },
    signal,
    skipAuthRefresh: true,
    skipAuthInjection: true,
  } satisfies AxiosRequestConfig & { skipAuthInjection: boolean; skipAuthRefresh: boolean };
}

export function flowStudioApi(token: string, sectorId: number) {
  const studio = "/api/whatsapp/message-flow-studio";
  const base = studio + "/sectors/" + sectorId;
  return {
    async botTriggers(signal: AbortSignal) {
      return (
        await client.ax.get<{ data: BotTriggers }>(base + "/bot-triggers", session(token, signal))
      ).data.data;
    },
    async saveBotTriggers(revision: number, rules: BotTrigger[], signal: AbortSignal) {
      return (
        await client.ax.put<{ data: BotTriggers }>(
          base + "/bot-triggers",
          { revision, rules },
          session(token, signal),
        )
      ).data.data;
    },
    async simulateBotTriggers(rules: BotTrigger[], scenario: TriggerScenario, signal: AbortSignal) {
      return (
        await client.ax.post<{ data: { matched: boolean; bot: CatalogBot | null } }>(
          base + "/bot-triggers/simulate",
          { rules, ...scenario },
          session(token, signal),
        )
      ).data.data;
    },
    async list(signal: AbortSignal) {
      return (await client.ax.get<FlowLibrary>(base + "/flows", session(token, signal))).data;
    },
    async previewContract(mode: ResponseContract["mode"], source: string, signal: AbortSignal) {
      return (
        await client.ax.post<ResponseContract>(
          base + "/response-contract/preview",
          { mode, source },
          session(token, signal),
        )
      ).data;
    },
    async integrations(signal: AbortSignal) {
      return (await client.ax.get<IntegrationCatalog>(studio + "/integrations", session(token, signal))).data;
    },
    async createIntegration(input: IntegrationInput, signal: AbortSignal) {
      return (await client.ax.post<Integration>(studio + "/integrations", input, session(token, signal))).data;
    },
    async updateIntegration(id: number, input: IntegrationUpdate, signal: AbortSignal) {
      return (
        await client.ax.patch<Integration>(
          studio + "/integrations/" + id,
          input,
          session(token, signal),
        )
      ).data;
    },
    async save(
      definition: Definition,
      source: Pick<StudioFlow, "id" | "revision"> | null,
      signal: AbortSignal,
    ) {
      if (source) {
        return (
          await client.ax.put<StudioFlow>(
            base + "/flows/" + source.id,
            { ...definition, revision: source.revision },
            session(token, signal),
          )
        ).data;
      }
      return (await client.ax.post<StudioFlow>(base + "/flows", definition, session(token, signal)))
        .data;
    },
    async duplicate(source: StudioFlow, name: string, signal: AbortSignal) {
      return (
        await client.ax.post<StudioFlow>(
          base + "/flows/" + source.id + "/duplicate",
          { name, revision: source.revision },
          session(token, signal),
        )
      ).data;
    },
    async validate(steps: StudioStep[], signal: AbortSignal) {
      return (
        await client.ax.post<{ valid: boolean; errors: string[] }>(
          base + "/validate",
          { steps },
          session(token, signal),
        )
      ).data;
    },
    async activate(flow: StudioFlow, activeFingerprint: string, signal: AbortSignal) {
      return (
        await client.ax.post<FlowLibrary>(
          base + "/flows/" + flow.id + "/activate",
          { revision: flow.revision, activeFingerprint },
          session(token, signal),
        )
      ).data;
    },
    async simulate(steps: StudioStep[], input: SimulationInput, signal: AbortSignal) {
      return (
        await client.ax.post<Simulation>(
          base + "/simulate",
          { steps, ...input },
          session(token, signal),
        )
      ).data;
    },
    async contacts(term: string, page: number, signal: AbortSignal) {
      const phone = /^[0-9\s()+.-]+$/.test(term);
      const params = {
        page,
        perPage: 10,
        ...(phone ? { phone: term.replace(/\D/g, "") } : { name: term }),
      };
      return (
        await client.ax.get<{ data: StudioContact[]; pagination: { totalPages: number } }>(
          "/api/whatsapp/contacts/customer",
          { ...session(token, signal), params },
        )
      ).data;
    },
    async wallets(signal: AbortSignal) {
      const items: NamedItem[] = [];
      let after: number | null = null;
      do {
        const { data }: { data: { data: NamedItem[]; nextCursor: number | null } } =
          await client.ax.get("/api/wallets/manage", {
            ...session(token, signal),
            params: after === null ? {} : { after },
          });
        items.push(...data.data);
        if (
          data.nextCursor != null &&
          (!Number.isSafeInteger(data.nextCursor) || data.nextCursor <= (after ?? 0))
        )
          throw new Error("Paginação de carteiras inválida.");
        after = data.nextCursor;
      } while (after != null);
      return items;
    },
  };
}
export type StudioApi = ReturnType<typeof flowStudioApi>;
