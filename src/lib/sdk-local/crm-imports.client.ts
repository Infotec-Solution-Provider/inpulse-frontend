import ApiClient from "./api-client";
import { crmMutationConfig, type CrmRequestContext } from "./crm-request-context";
import type {
  ImportCapabilities,
  ImportJob,
  ImportPreviewInput,
  LocalityCorrection,
} from "./types/crm-imports.types";

const uploadChunkChars = 128 * 1024;

/** All requests bind the captured credentials, including result/report reads. Never refresh/retry a write. */
export default class CrmImportsClient extends ApiClient {
  constructor(
    baseUrl: string,
    private readonly context: CrmRequestContext,
  ) {
    super(baseUrl);
  }
  private config() {
    return crmMutationConfig(this.context);
  }
  async capabilities(): Promise<ImportCapabilities> {
    return (
      await this.ax.get<{ data: ImportCapabilities }>(
        "/api/crm-imports/capabilities",
        this.config(),
      )
    ).data.data;
  }
  async preview(input: ImportPreviewInput): Promise<ImportJob> {
    if (input.text.length > uploadChunkChars) return this.previewUpload(input);
    return (
      await this.ax.post<{ data: ImportJob }>("/api/crm-imports/preview", input, {
        ...this.config(),
        timeout: ApiClient.UPLOAD_TIMEOUT_MS,
      })
    ).data.data;
  }
  private async previewUpload({ text, ...input }: ImportPreviewInput): Promise<ImportJob> {
    const config = this.config();
    const start = await this.ax.post<{ data: { id: string } }>(
      "/api/crm-imports/uploads",
      {},
      config,
    );
    const path = `/api/crm-imports/uploads/${encodeURIComponent(start.data.data.id)}`;
    try {
      let offset = 0;
      while (offset < text.length) {
        let end = Math.min(text.length, offset + uploadChunkChars);
        if (end < text.length && /[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end--;
        const {
          data: { data },
        } = await this.ax.post<{ data: { offset: number } }>(
          `${path}/chunks`,
          { text: text.slice(offset, end), offset },
          config,
        );
        if (data.offset !== end) throw new Error("O CRM recebeu apenas parte do arquivo.");
        offset = end;
      }
      return (
        await this.ax.post<{ data: ImportJob }>(`${path}/preview`, input, {
          ...config,
          timeout: ApiClient.UPLOAD_TIMEOUT_MS,
        })
      ).data.data;
    } catch (error) {
      await this.ax.delete(path, { ...config, timeout: 5000 }).catch(() => {});
      throw error;
    }
  }
  async result(id: string, page?: number): Promise<ImportJob> {
    return (
      await this.ax.get<{ data: ImportJob }>(`/api/crm-imports/${encodeURIComponent(id)}`, {
        ...this.config(),
        params: { page },
      })
    ).data.data;
  }
  async readyRows(id: string): Promise<number[]> {
    return (
      await this.ax.get<{ data: number[] }>(
        `/api/crm-imports/${encodeURIComponent(id)}/ready-rows`,
        this.config(),
      )
    ).data.data;
  }
  async correctLocality(id: string, correction: LocalityCorrection): Promise<ImportJob> {
    return (
      await this.ax.post<{ data: ImportJob }>(
        `/api/crm-imports/${encodeURIComponent(id)}/locality`,
        { ...correction, page: 0 },
        { ...this.config(), timeout: ApiClient.UPLOAD_TIMEOUT_MS },
      )
    ).data.data;
  }
  async execute(id: string, rows: number[], page?: number, revision?: number): Promise<ImportJob> {
    return (
      await this.ax.post<{ data: ImportJob }>(
        `/api/crm-imports/${encodeURIComponent(id)}/execute`,
        { rows, page, revision },
        this.config(),
      )
    ).data.data;
  }
  async discard(id: string): Promise<void> {
    await this.ax.delete(`/api/crm-imports/${encodeURIComponent(id)}`, this.config());
  }
  async report(id: string): Promise<Blob> {
    return (
      await this.ax.get<Blob>(`/api/crm-imports/${encodeURIComponent(id)}/errors.csv`, {
        ...this.config(),
        responseType: "blob",
      })
    ).data;
  }
}
