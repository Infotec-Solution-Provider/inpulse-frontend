import ApiClient from "./api-client";
import { crmMutationConfig, type CrmRequestContext } from "./crm-request-context";
import type { ImportLocality, LocalityCorrection } from "./types/crm-imports.types";

export type ErpImportKind = "customers" | "purchases";
export interface ErpImportJob {
  locality?: ImportLocality;
  id: string;
  kind: ErpImportKind;
  status: "preview" | "running" | "complete" | "paused";
  expiresAt: string;
  counts: Record<
    | "lines"
    | "customers"
    | "purchases"
    | "items"
    | "ready"
    | "invalid"
    | "inserted"
    | "updated"
    | "unchanged"
    | "failed"
    | "unknown",
    number
  >;
  issues: { line: number; message: string }[];
  warnings: string[];
}

const CHUNK_BYTES = 512 * 1024;

export default class CrmErpImportsClient extends ApiClient {
  private readonly path: string;

  constructor(
    baseUrl: string,
    private readonly context: CrmRequestContext,
    kind: ErpImportKind,
  ) {
    super(baseUrl);
    this.path = `/api/crm-erp-imports/${kind}`;
  }

  async preview(file: File, progress: (percentage: number) => void, signal: AbortSignal) {
    const config = { ...crmMutationConfig(this.context), signal };
    const {
      data: {
        data: { id },
      },
    } = await this.ax.post<{ data: { id: string } }>(`${this.path}/uploads`, {}, config);
    const upload = `${this.path}/uploads/${encodeURIComponent(id)}`;
    try {
      let offset = 0;
      while (offset < file.size) {
        const end = Math.min(offset + CHUNK_BYTES, file.size);
        const {
          data: { data },
        } = await this.ax.put<{ data: { offset: number } }>(upload, file.slice(offset, end), {
          ...config,
          headers: {
            ...config.headers,
            "Content-Type": "application/octet-stream",
            "x-upload-offset": String(offset),
          },
        });
        if (data.offset !== end) throw new Error("O CRM recebeu apenas parte do arquivo.");
        offset = end;
        progress(Math.floor((offset * 100) / file.size));
      }
      return (
        await this.ax.post<{ data: ErpImportJob }>(
          `${upload}/preview`,
          {},
          { ...config, timeout: ApiClient.UPLOAD_TIMEOUT_MS },
        )
      ).data.data;
    } catch (error) {
      await this.ax
        .delete(upload, { ...crmMutationConfig(this.context), timeout: 5000 })
        .catch(() => {});
      throw error;
    }
  }

  async result(id: string) {
    return (
      await this.ax.get<{ data: ErpImportJob }>(
        `${this.path}/${encodeURIComponent(id)}`,
        crmMutationConfig(this.context),
      )
    ).data.data;
  }

  async active() {
    return (
      await this.ax.get<{ data: { job: ErpImportJob | null; upload: { id: string } | null } }>(
        `${this.path}/active`,
        crmMutationConfig(this.context),
      )
    ).data.data;
  }

  async discardUpload(id: string) {
    await this.ax.delete(
      `${this.path}/uploads/${encodeURIComponent(id)}`,
      crmMutationConfig(this.context),
    );
  }

  async correctLocality(id: string, correction: LocalityCorrection) {
    return (
      await this.ax.post<{ data: ErpImportJob }>(
        `${this.path}/${encodeURIComponent(id)}/locality`,
        correction,
        { ...crmMutationConfig(this.context), timeout: ApiClient.UPLOAD_TIMEOUT_MS },
      )
    ).data.data;
  }

  async execute(id: string, revision?: number) {
    return (
      await this.ax.post<{ data: ErpImportJob }>(
        `${this.path}/${encodeURIComponent(id)}/execute`,
        { revision },
        crmMutationConfig(this.context),
      )
    ).data.data;
  }

  async report(id: string) {
    return (
      await this.ax.get<Blob>(`${this.path}/${encodeURIComponent(id)}/errors.csv`, {
        ...crmMutationConfig(this.context),
        responseType: "blob",
      })
    ).data;
  }

  async discard(id: string) {
    await this.ax.delete(`${this.path}/${encodeURIComponent(id)}`, crmMutationConfig(this.context));
  }
}
