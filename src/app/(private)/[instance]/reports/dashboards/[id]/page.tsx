"use client";
import { Alert, Autocomplete, TextField } from "@mui/material";
import Link from "next/link";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";
import { ReportFormControls, ReportQueryStatus } from "@/components/reports/ReportFormControls";
import { AuthContext } from "@/app/auth-context";
import { reportPeriodLabel } from "@/lib/reports/filters";

import { useContext, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { getDashboard, getMetrics, addDashboardItem, removeDashboardItem } from "@/lib/reports/api";
import { useDashboardExecution } from "@/lib/hooks/useDashboardExecution";
import { MetricVisualizer } from "@/components/reports/MetricVisualizer";
import { Dashboard, Metric } from "@/types/reports";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import CircularProgress from "@mui/material/CircularProgress";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Tooltip from "@mui/material/Tooltip";
import { Add as AddIcon } from "@/lib/ui-system/crm-icons";
import { Delete as DeleteIcon } from "@/lib/ui-system/crm-icons";

export default function DashboardViewPage() {
  const { instance, id } = useParams<{ instance: string; id: string }>();
  const { user } = useContext(AuthContext);
  return (
    <DashboardViewContent
      key={instance + ":" + user?.CODIGO + ":" + id}
      instance={instance}
      id={id}
    />
  );
}

function DashboardViewContent({ instance, id }: { instance: string; id: string }) {
  const [error, setError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [availableMetrics, setAvailableMetrics] = useState<Metric[]>([]);
  const [selectedMetricId, setSelectedMetricId] = useState("");
  const [saving, setSaving] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const metricsIds = (dashboard?.items ?? []).map((item) => item.metricId);
  const form = useDashboardExecution(
    instance + ":" + id + ":" + metricsIds.join(","),
    id,
    metricsIds,
  );

  const reload = (signal?: AbortSignal) =>
    getDashboard(id, signal)
      .then((next) => {
        if (!signal?.aborted) {
          setError(null);
          setDashboard(next);
        }
      })
      .catch((cause: unknown) => {
        if (!signal?.aborted)
          setError(cause instanceof Error ? cause.message : "Falha ao carregar o painel.");
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });

  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const existingMetricIds = useMemo(
    () => new Set((dashboard?.items ?? []).map((it) => it.metricId)),
    [dashboard],
  );

  const selectableMetrics = useMemo(
    () => availableMetrics.filter((m) => !existingMetricIds.has(m.id)),
    [availableMetrics, existingMetricIds],
  );

  const loadMetrics = async () => {
    setActionError(null);
    setLoadingMetrics(true);
    try {
      setAvailableMetrics(await getMetrics());
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Falha ao carregar as métricas.");
    } finally {
      setLoadingMetrics(false);
    }
  };

  const openAddDialog = () => {
    setAddOpen(true);
    setSelectedMetricId("");
    void loadMetrics();
  };

  const handleAdd = async () => {
    if (!selectedMetricId || !dashboard || saving) return;
    setSaving(true);
    setActionError(null);
    try {
      await addDashboardItem(dashboard.id, selectedMetricId, dashboard.items?.length ?? 0);
      setAddOpen(false);
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Falha ao adicionar a métrica.");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!dashboard || !removeTarget || removing) return;
    setRemoving(true);
    setActionError(null);
    try {
      await removeDashboardItem(dashboard.id, removeTarget.id);
      setRemoveTarget(null);
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Falha ao remover a métrica.");
    } finally {
      setRemoving(false);
    }
  };

  if (loading || !dashboard) {
    return (
      <ReportPageShell
        instance={instance}
        category="Painéis e métricas"
        title="Painel personalizado"
      >
        <Alert
          severity={loading ? "info" : "error"}
          action={
            loading ? undefined : (
              <Button
                onClick={() => {
                  setLoading(true);
                  void reload();
                }}
              >
                Tentar novamente
              </Button>
            )
          }
        >
          {loading ? "Carregando painel…" : (error ?? "Painel não encontrado.")}
        </Alert>
      </ReportPageShell>
    );
  }

  const sortedItems = [...(dashboard.items ?? [])].sort((a, b) => a.position - b.position);
  const failures = form.result
    ? sortedItems.filter((item) => form.result?.[item.metricId]?.status !== "completed").length
    : 0;
  const metricsMap = new Map<string, Metric>(
    (dashboard.items ?? []).map((item) => [item.metricId, item.metric as Metric]),
  );

  return (
    <ReportPageShell
      instance={instance}
      category="Painéis e métricas"
      title={dashboard.name}
      description={dashboard.description ?? undefined}
      actions={
        <>
          <Button component={Link} href={"/" + instance + "/reports/dashboards"}>
            Ver painéis
          </Button>
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={openAddDialog}
            disabled={form.loading}
          >
            Adicionar métrica
          </Button>
        </>
      }
    >
      {error && <Alert severity="error">{error}</Alert>}
      {sortedItems.length > 0 && (
        <>
          <ReportFormControls form={form} period={form.draft} setPeriod={form.setDraft} />
          <ReportQueryStatus
            query={form}
            labels={form.applied ? [reportPeriodLabel(form.applied)] : []}
            notices={
              failures
                ? [
                    `${failures} de ${sortedItems.length} métricas falharam. Confira os cartões antes de usar o resultado.`,
                  ]
                : undefined
            }
          />
        </>
      )}
      {sortedItems.length === 0 ? (
        <div className="ip-report-panel ip-report-muted flex flex-col items-center justify-center gap-3">
          <Typography>Nenhuma métrica adicionada a este dashboard.</Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAddDialog}>
            Adicionar métrica
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {sortedItems.map((item) => {
            const metric = metricsMap.get(item.metricId);
            if (!metric) return null;
            const result = form.result?.[item.metricId];
            return (
              <div key={item.id} className="group relative">
                <Tooltip title="Remover do dashboard">
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={"Remover " + metric.name + " do painel"}
                    onClick={() => {
                      setActionError(null);
                      setRemoveTarget({ id: item.id, name: metric.name });
                    }}
                    disabled={removing || form.loading}
                    sx={{
                      position: "absolute",
                      top: 4,
                      right: 4,
                      zIndex: 1,
                      bgcolor: "background.paper",
                      boxShadow: 1,
                    }}
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <MetricVisualizer
                  metric={metric}
                  status={
                    result?.status === "completed"
                      ? "done"
                      : form.result
                        ? "failed"
                        : form.loading
                          ? "pending"
                          : "idle"
                  }
                  data={result?.data}
                  error={result?.error}
                />
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={addOpen}
        onClose={() => {
          if (!saving) setAddOpen(false);
        }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Adicionar métrica ao dashboard</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          {loadingMetrics ? (
            <CircularProgress size={20} aria-label="Carregando métricas" />
          ) : actionError ? (
            <Alert
              severity="error"
              action={<Button onClick={() => void loadMetrics()}>Recarregar opções</Button>}
            >
              {actionError}
            </Alert>
          ) : selectableMetrics.length === 0 ? (
            <Typography color="text.secondary">
              {availableMetrics.length === 0
                ? "Nenhuma métrica criada ainda. Cadastre uma em Métricas → Nova Métrica."
                : "Todas as métricas disponíveis já estão neste dashboard."}
            </Typography>
          ) : (
            <Autocomplete
              size="small"
              sx={{ mt: 1 }}
              options={selectableMetrics}
              value={selectableMetrics.find((metric) => metric.id === selectedMetricId) ?? null}
              getOptionLabel={(metric) => metric.name + " · " + metric.tableName}
              getOptionKey={(metric) => metric.id}
              onChange={(_, metric) => setSelectedMetricId(metric?.id ?? "")}
              renderInput={(params) => <TextField {...params} label="Pesquisar métrica" />}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setAddOpen(false)}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={handleAdd}
            disabled={!selectedMetricId || loadingMetrics || saving}
          >
            {saving ? <CircularProgress size={18} /> : "Adicionar"}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={!!removeTarget}
        onClose={() => {
          if (!removing) setRemoveTarget(null);
        }}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Remover métrica do painel</DialogTitle>
        <DialogContent>
          <p>Confirme a remoção de {removeTarget?.name} deste painel.</p>
          {actionError && !addOpen && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {actionError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={removing} onClick={() => setRemoveTarget(null)}>
            Cancelar
          </Button>
          <Button
            color="error"
            variant="contained"
            disabled={removing}
            onClick={() => void handleRemove()}
          >
            {removing ? "Removendo…" : "Remover"}
          </Button>
        </DialogActions>
      </Dialog>
    </ReportPageShell>
  );
}
