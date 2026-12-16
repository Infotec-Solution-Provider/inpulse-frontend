"use client";
import { normalizeReportSearch } from "@/lib/reports/catalog";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";
import { CrmFilters, CrmTableHead, useCrmQueryState } from "@/lib/ui-system";

import { useContext, useEffect, useState } from "react";
import { getMetrics, deleteMetric } from "@/lib/reports/api";
import { Alert, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { AuthContext } from "@/app/auth-context";
import { Metric } from "@/types/reports";
import { useParams, useRouter } from "next/navigation";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableRow from "@mui/material/TableRow";
import TableCell from "@mui/material/TableCell";
import { Add as AddIcon } from "@/lib/ui-system/crm-icons";

const VIZ_LABELS: Record<string, string> = {
  bar: "Barra",
  line: "Linha",
  pie: "Pizza",
  table: "Tabela",
  card: "Card",
};

export default function MetricsPage() {
  const { instance } = useParams<{ instance: string }>();
  const { user } = useContext(AuthContext);
  return <MetricsList key={instance + ":" + user?.CODIGO} instance={instance} />;
}

function MetricsList({ instance }: { instance: string }) {
  const router = useRouter();
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [target, setTarget] = useState<Metric | null>(null);
  const [request, setRequest] = useState(0);
  function refresh() {
    setLoading(true);
    setError(null);
    setRequest((current) => current + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    void getMetrics(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setMetrics(items);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : "Falha ao carregar as métricas.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [request]);

  async function handleDelete() {
    if (!target || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteMetric(target.id);
      setMetrics((previous) => previous.filter((metric) => metric.id !== target.id));
      setTarget(null);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Falha ao excluir a métrica.");
    } finally {
      setDeleting(false);
    }
  }

  const [filters, setFilters] = useCrmQueryState<Record<string, string>>("report-metrics-list", {});
  const filtered = metrics.filter(
    (metric) =>
      !filters.name ||
      normalizeReportSearch(metric.name + " " + (metric.description ?? "")).includes(
        normalizeReportSearch(filters.name),
      ),
  );
  return (
    <ReportPageShell
      instance={instance}
      category="Painéis e métricas"
      title="Métricas"
      description="Organize as definições de métricas dos relatórios."
      actions={
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => router.push(`/${instance}/reports/metrics/new`)}
        >
          Nova métrica
        </Button>
      }
    >
      <CrmFilters
        fields={[{ key: "name", label: "Pesquisar por nome ou descrição" }]}
        values={filters}
        onApply={setFilters}
        onRefresh={refresh}
        loading={loading}
      />
      {loading ? (
        <div className="ip-crud-state">
          <CircularProgress size={24} />
        </div>
      ) : error ? (
        <Alert severity="error" action={<Button onClick={refresh}>Tentar novamente</Button>}>
          {error}
        </Alert>
      ) : filtered.length === 0 ? (
        <div className="ip-crud-record ip-crud-state">
          {filters.name ? "Nenhuma métrica corresponde à busca." : "Nenhuma métrica cadastrada."}
        </div>
      ) : (
        <div className="ip-crud-table">
          <Table>
            <CrmTableHead
              labels={["Nome", "Tabela", "Agregação", "Coluna", "Visualização", "Ações"]}
            />
            <TableBody>
              {filtered.map((m) => (
                <TableRow key={m.id} hover>
                  <TableCell data-label="Nome">{m.name}</TableCell>
                  <TableCell data-label="Tabela">
                    <code>{m.tableName}</code>
                  </TableCell>
                  <TableCell data-label="Agregação">{m.aggregation.toUpperCase()}</TableCell>
                  <TableCell data-label="Coluna">{m.column}</TableCell>
                  <TableCell data-label="Visualização">
                    <Chip
                      label={VIZ_LABELS[m.visualizationType] ?? m.visualizationType}
                      size="small"
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell data-label="Ações" align="right">
                    <Button
                      color="error"
                      aria-label={"Excluir " + m.name}
                      onClick={() => {
                        setDeleteError(null);
                        setTarget(m);
                      }}
                    >
                      Excluir
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <CrmDialog
        open={!!target}
        onClose={() => {
          if (!deleting) setTarget(null);
        }}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Excluir métrica</DialogTitle>
        <DialogContent>
          <p>Confirme a exclusão de {target?.name}.</p>
          {deleteError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {deleteError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={deleting} onClick={() => setTarget(null)}>
            Cancelar
          </Button>
          <Button
            color="error"
            variant="contained"
            disabled={deleting}
            onClick={() => void handleDelete()}
          >
            {deleting ? "Excluindo…" : "Excluir"}
          </Button>
        </DialogActions>
      </CrmDialog>
    </ReportPageShell>
  );
}
