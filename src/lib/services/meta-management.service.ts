import type { AxiosRequestConfig } from "axios";
import ApiClient from "@/lib/sdk-local/api-client";

export interface MetaAccountNumber {
  clientId: number;
  name: string;
  phone: string | null;
}

export interface MetaAccount {
  id: string;
  name: string;
  numbers: MetaAccountNumber[];
}

export interface MetaNumber extends MetaAccountNumber {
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

function accountPath(accountId: string) {
  return `${base}/accounts/${encodeURIComponent(accountId)}`;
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
  async listAccounts(signal: AbortSignal) {
    const { data } = await client.ax.get<{ accounts: MetaAccount[] }>(`${base}/accounts`, { signal });
    return data.accounts;
  },
  async listTemplates(
    accountId: string,
    params: { after?: string; status?: string; language?: string },
    signal: AbortSignal,
  ) {
    const { data } = await client.ax.get<{ templates: MetaTemplate[]; nextCursor: string | null }>(
      `${accountPath(accountId)}/templates`,
      { params, signal },
    );
    return data;
  },
  async createTemplate(accountId: string, input: CreateMetaTemplate, token: string, signal: AbortSignal) {
    const { data } = await client.ax.post<{ template: MetaTemplate }>(
      `${accountPath(accountId)}/templates`,
      input,
      mutationConfig(token, signal),
    );
    return data.template;
  },
  async listNumbers(accountId: string, signal: AbortSignal) {
    const { data } = await client.ax.get<{ numbers: MetaNumber[] }>(
      `${accountPath(accountId)}/numbers`,
      { signal },
    );
    return data.numbers;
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
