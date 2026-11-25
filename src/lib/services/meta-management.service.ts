import type { AxiosRequestConfig } from "axios";
import ApiClient from "@/lib/sdk-local/api-client";

export interface MetaChannel {
  clientId: number;
  name: string;
  phone: string | null;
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
}

export interface CreateMetaTemplate {
  name: string;
  language: string;
  category: "UTILITY" | "MARKETING";
  body: string;
  examples: string[];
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
