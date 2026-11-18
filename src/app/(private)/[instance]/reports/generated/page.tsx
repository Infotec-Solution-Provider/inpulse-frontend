"use client";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";
import { Button, MenuItem, TextField } from "@mui/material";
import { useContext } from "react";
import { AuthContext } from "@/app/auth-context";
import Link from "next/link";

import { AssessmentOutlined as AssessmentOutlinedIcon } from "@/lib/ui-system/crm-icons";
import Alert from "@mui/material/Alert";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { listGeneratedReports } from "@/lib/reports/api";
import type { GeneratedReportArtifact } from "@/types/generated-reports";

export default function GeneratedReportsPage() {
  const { instance } = useParams<{ instance: string }>();
  const { user } = useContext(AuthContext);
  return <GeneratedReportList key={instance + ":" + user?.CODIGO} instance={instance} />;
}

function GeneratedReportList({ instance }: { instance: string }) {
  const [reports, setReports] = useState<GeneratedReportArtifact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void listGeneratedReports({ page, search, status }, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return;
          if (!Array.isArray(data.items)) {
            throw new Error(
              "O serviço de relatórios ainda precisa ser atualizado para esta pesquisa.",
            );
          }
          setReports(data.items);
          setHasNext(data.hasNext);
        })
        .catch((cause: unknown) => {
          if (!controller.signal.aborted)
            setError(cause instanceof Error ? cause.message : "Falha ao listar relatórios.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, retry, search, status]);

  function loadPage(next: number) {
    setLoading(true);
    setError(null);
    setPage(next);
  }
  return (
    <ReportPageShell
      instance={instance}
      category="Personalizados"
      title="Relatórios personalizados"
      description="Encontre relatórios salvos pela equipe e seus rascunhos privados."
    >
      <div className="flex flex-wrap gap-3">
        <TextField
          size="small"
          label="Pesquisar relatórios personalizados"
          value={search}
          inputProps={{ maxLength: 120 }}
          onChange={(event) => {
            setSearch(event.target.value);
            loadPage(1);
          }}
        />
        <TextField
          select
          size="small"
          label="Situação"
          value={status}
          sx={{ minWidth: 165 }}
          onChange={(event) => {
            setStatus(event.target.value);
            loadPage(1);
          }}
        >
          <MenuItem value="all">Todos</MenuItem>
          <MenuItem value="SAVED">Salvos</MenuItem>
          <MenuItem value="DRAFT">Rascunhos</MenuItem>
        </TextField>
      </div>
      {loading ? (
        <div className="flex justify-center p-16">
          <CircularProgress aria-label="Carregando relatórios personalizados" />
        </div>
      ) : error ? (
        <Alert
          severity="error"
          action={
            <Button
              onClick={() => {
                loadPage(page);
                setRetry((value) => value + 1);
              }}
            >
              Tentar novamente
            </Button>
          }
        >
          {error}
        </Alert>
      ) : reports.length === 0 ? (
        <Alert severity="info">
          {search || status !== "all"
            ? "Nenhum relatório corresponde à pesquisa."
            : "Nenhum relatório personalizado foi criado."}
        </Alert>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {reports.map((report) => (
            <Card key={report.id} variant="outlined">
              <CardActionArea component={Link} href={`/${instance}/reports/generated/${report.id}`}>
                <CardContent>
                  <div className="mb-3 flex items-center justify-between">
                    <AssessmentOutlinedIcon color="primary" />
                    <Chip
                      size="small"
                      color={report.status === "SAVED" ? "success" : "default"}
                      label={report.status === "SAVED" ? "Salvo" : "Rascunho"}
                    />
                  </div>
                  <Typography fontWeight={700}>{report.title}</Typography>
                  <Typography variant="body2" color="text.secondary" className="line-clamp-2">
                    {report.description || report.summary || "Sem descrição."}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Editado em {new Date(report.updatedAt).toLocaleString("pt-BR")}
                  </Typography>
                  {report.lastExecutedAt && (
                    <Typography variant="caption" color="text.secondary" display="block">
                      Última execução em {new Date(report.lastExecutedAt).toLocaleString("pt-BR")}
                    </Typography>
                  )}
                </CardContent>
              </CardActionArea>
            </Card>
          ))}
        </div>
      )}
      {!loading && !error && (page > 1 || hasNext) && (
        <nav
          aria-label="Páginas de relatórios personalizados"
          className="flex flex-wrap items-center gap-3"
        >
          <Button variant="outlined" disabled={page === 1} onClick={() => loadPage(page - 1)}>
            Anterior
          </Button>
          <span role="status">Página {page}</span>
          <Button variant="outlined" disabled={!hasNext} onClick={() => loadPage(page + 1)}>
            Próxima
          </Button>
        </nav>
      )}
    </ReportPageShell>
  );
}
