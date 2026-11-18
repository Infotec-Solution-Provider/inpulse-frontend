"use client";

import { useContext, useState } from "react";
import { Alert, Button, MenuItem, TextField } from "@mui/material";
import { Download, Trash2 } from "lucide-react";
import { Formatter } from "@in.pulse-crm/utils";
import { ReportResultTable } from "@/components/reports/ReportResults";
import { downloadReportFile, reportPeriodLabel } from "@/lib/reports/filters";
import reportsService from "@/lib/services/reports.service";
import { isAxiosError } from "axios";
import type { ChatsReportStatus } from "@/lib/sdk-local";
import { ChatsReportContext } from "./chats-reports-context";

const statuses = {
  pending: "Aguardando",
  processing: "Processando",
  completed: "Finalizado",
  failed: "Falhou",
};

export default function ChatsReportList() {
  const {
    reports,
    loading,
    error,
    reload,
    deleteReport,
    users,
    page,
    hasNext,
    status,
    setPage,
    setStatus,
  } = useContext(ChatsReportContext);
  const names = new Map(users.map((user) => [String(user.CODIGO), user.NOME]));

  const [downloading, setDownloading] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function download(id: number) {
    setDownloading(id);
    setDownloadError(null);
    try {
      const file = await reportsService.downloadChatsReport(id);
      downloadReportFile("conversas-" + id + ".zip", file);
    } catch (error) {
      setDownloadError(
        isAxiosError(error) && error.response?.status === 404
          ? "Este arquivo não está disponível. Gere novamente a exportação para baixar."
          : "Não foi possível baixar o arquivo. Tente novamente.",
      );
    } finally {
      setDownloading(null);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <TextField
          select
          size="small"
          label="Situação do arquivo"
          value={status}
          sx={{ minWidth: 190 }}
          onChange={(event) => setStatus(event.target.value as "all" | ChatsReportStatus)}
        >
          <MenuItem value="all">Todas</MenuItem>
          {Object.entries(statuses).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <Button disabled={loading} onClick={reload}>
          Atualizar histórico
        </Button>
      </div>
      {loading && <Alert severity="info">Carregando histórico…</Alert>}
      {error && <Alert severity="error">{error}</Alert>}
      {downloadError && <Alert severity="error">{downloadError}</Alert>}
      {!loading || reports.length > 0 ? (
        <ReportResultTable
          title="Histórico de arquivos"
          columns={[
            "Status",
            "Operador",
            "Solicitado em",
            "Período",
            "Conversas",
            "Mensagens",
            "Formato",
            "Ações",
          ].map((label) => ({ label }))}
          searchHint="Operador, formato, período ou situação"
          searchLabel="Buscar nesta página"
          externalPagination
          exportDisabled
          rows={reports.map((report) => {
            const label = statuses[report.status as keyof typeof statuses] ?? report.status;
            const operator =
              report.userId === null || report.userId === "*"
                ? "Todos"
                : names.get(String(report.userId)) || "Operador " + report.userId;
            const period =
              report.startDate && report.endDate
                ? reportPeriodLabel({
                    startDate: report.startDate.slice(0, 10),
                    endDate: report.endDate.slice(0, 10),
                  })
                : "Conversa avulsa";
            const inProgress = report.status === "pending" || report.status === "processing";
            const requested = Formatter.date(report.exportDate);
            const format = report.format.toUpperCase();
            return {
              key: report.id,
              search: [label, operator, report.userId, period, requested, format].join(" "),
              cells: [
                label +
                  (report.status === "processing" && report.progress > 0
                    ? " (" + report.progress + "%)"
                    : ""),
                operator,
                requested,
                period,
                report.chats ?? "—",
                report.messages ?? "—",
                format,
                <div key="actions" className="flex items-center gap-2">
                  {report.status === "completed" && report.fileId && (
                    <Button
                      size="small"
                      disabled={downloading !== null}
                      onClick={() => void download(report.id)}
                      startIcon={<Download size={15} />}
                    >
                      {downloading === report.id ? "Baixando…" : "Baixar"}
                    </Button>
                  )}
                  <Button
                    size="small"
                    color="error"
                    disabled={inProgress}
                    onClick={() => void deleteReport(report.id)}
                    startIcon={<Trash2 size={15} />}
                  >
                    Excluir
                  </Button>
                </div>,
              ],
            };
          })}
        />
      ) : null}
      {!error && (page > 1 || hasNext) && (
        <nav
          aria-label="Páginas do histórico de arquivos"
          className="flex flex-wrap items-center gap-3"
        >
          <Button disabled={loading || page === 1} onClick={() => setPage(page - 1)}>
            Anterior
          </Button>
          <span role="status">Página {page}</span>
          <Button disabled={loading || !hasNext} onClick={() => setPage(page + 1)}>
            Próxima
          </Button>
        </nav>
      )}
    </>
  );
}
