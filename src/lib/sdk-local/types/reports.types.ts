export type ReportType = "chats";
export type ChatsReportFormat = "txt" | "csv" | "pdf";
export type ChatsReportStatus = "pending" | "processing" | "completed" | "failed";

export interface ChatsReport {
    id: number;
    userId: string | null;
    fileId: number | null;
    instance: string;
    chatId: number | null;
    contactId: number | null;
    startDate: string | null;
    endDate: string | null;
    exportDate: string;
    chats: number | null;
    messages: number | null;
    format: ChatsReportFormat;
    status: ChatsReportStatus;
}

export interface GenerateChatsReportOptions {
    userId?: string;
    format: ChatsReportFormat;
    startDate?: string;
    endDate?: string;
    chatId?: number;
}

export interface SQLReportColumn {
  name: string;
  type: string;
}

export type SQLReportRow = Record<string, any>;

export interface SqlReport {
  id: string;
  description: string;
  sql: string;
  createdAt: string;
  status: "pending" | "completed" | "failed";
  resultUrl?: string;
}

export interface ExecuteSqlReportOptions {
  sql: string;
  description?: string;
}

export interface ExportSqlReportOptions extends ExecuteSqlReportOptions {
	format: "pdf" | "csv";
}
