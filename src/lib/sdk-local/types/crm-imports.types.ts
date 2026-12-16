export interface ImportField {
  name: string;
  label: string;
  type: string;
  updateOnly?: boolean;
}
export interface ImportCapabilities {
  limits: {
    bytes: number;
    columns: number;
    cell: number;
    batch: number;
    ttlMs: number;
  };
  fields: ImportField[];
  createEnabled: boolean;
  phoneWritesEnabled: boolean;
  createReason: string | null;
  retention: string;
}
export type ImportState =
  | "ready"
  | "invalid"
  | "duplicate"
  | "blocked"
  | "succeeded"
  | "failed"
  | "unknown";
export interface ImportRow {
  row: number;
  state: ImportState;
  errors: string[];
  values: string[];
  changes: Record<string, string | number | null>;
  before: Record<string, string | number | null> | null;
  customerId: number | null;
}
export interface LocalityCorrection {
  line: number;
  city: string;
  uf: string;
  revision: number;
}
export interface ImportLocality {
  invalid: number;
  revision: number;
  issues: { line: number; city: string; uf: string; message: string; suggestion?: string }[];
  corrections: {
    line: number;
    city: string;
    uf: string;
    originalCity: string;
    originalUf: string;
  }[];
}
export interface ImportJob {
  locality?: ImportLocality;
  id: string;
  mode: "create" | "update";
  expiresAt: number;
  running: boolean;
  headers: string[];
  rows: ImportRow[];
  counts: Record<ImportState, number>;
  page?: number;
  totalRows?: number;
  preparing?: boolean;
  previewError?: { code: string; message: string } | null;
  processedRows?: number[];
}
export interface ImportPreviewInput {
  text: string;
  delimiter: string;
  mapping: string[];
  mode: "create" | "update";
  identity: string;
  originId?: number;
  page?: number;
  background?: boolean;
}
