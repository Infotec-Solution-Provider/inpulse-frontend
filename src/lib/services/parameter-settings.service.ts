import ApiClient from "@/lib/sdk-local/api-client";
import type {
  HandoffDestinationOptions,
  ParameterChange,
  ParameterSettingsSnapshot,
  ParameterSource,
  ParameterTarget,
  ParameterTargets,
} from "@/lib/parameters/parameter-settings.types";

const clients = {
  whatsapp: new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005"),
  crm: new ApiClient(process.env.NEXT_PUBLIC_USERS_URL || "http://localhost:8001"),
};
const paths = { whatsapp: "/api/whatsapp/parameter-settings", crm: "/api/crm/parameter-settings" };

const parameterSettingsService = {
  async getTransferReason() {
    const { data } = await clients.whatsapp.ax.get<{ value: string | null }>(`${paths.whatsapp}/transfer-reason`);
    return data;
  },
  async saveTransferReason(value: string, previousValue: string | null) {
    const { data } = await clients.whatsapp.ax.patch<{ value: string | null }>(
      `${paths.whatsapp}/transfer-reason`, { value, previousValue },
    );
    return data;
  },
  async getTargets(scope: "SECTOR" | "USER", search: string, signal?: AbortSignal) {
    const response = await clients.whatsapp.ax.get<{ data: ParameterTargets }>(
      `${paths.whatsapp}/targets`,
      { params: { scope, search }, signal },
    );
    return response.data.data;
  },
  async getHandoffDestinations(
    userId: number,
    type: "wallet" | "user",
    search: string,
    selectedId: number | undefined,
    signal: AbortSignal,
  ) {
    const { data } = await clients.whatsapp.ax.get<{ data: HandoffDestinationOptions }>(
      `${paths.whatsapp}/handoff-destinations`,
      { params: { userId, type, search, selectedId }, signal },
    );
    return data.data;
  },
  async get(source: ParameterSource, signal?: AbortSignal, target?: ParameterTarget) {
    const response = await clients[source].ax.get<{ data: ParameterSettingsSnapshot }>(
      paths[source],
      { signal, params: source === "whatsapp" ? target : undefined },
    );
    return response.data.data;
  },
  async save(source: ParameterSource, changes: ParameterChange[], target?: ParameterTarget) {
    const response = await clients[source].ax.patch<{ data: ParameterSettingsSnapshot }>(
      paths[source],
      { changes, ...(source === "whatsapp" && target ? { target } : {}) },
    );
    return response.data.data;
  },
};
export default parameterSettingsService;
