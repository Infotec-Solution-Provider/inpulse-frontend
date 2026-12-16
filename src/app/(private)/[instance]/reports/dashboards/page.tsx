"use client";
import { normalizeReportSearch } from "@/lib/reports/catalog";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";
import { CrmFilters, useCrmQueryState } from "@/lib/ui-system";

import { useContext, useEffect, useState } from "react";
import { getDashboards, createDashboard } from "@/lib/reports/api";
import { Alert } from "@mui/material";
import { AuthContext } from "@/app/auth-context";
import { Dashboard } from "@/types/reports";
import { useParams, useRouter } from "next/navigation";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import CircularProgress from "@mui/material/CircularProgress";
import { Add as AddIcon } from "@/lib/ui-system/crm-icons";
import { Dashboard as DashboardIcon } from "@/lib/ui-system/crm-icons";

export default function DashboardsPage() {
  const { instance } = useParams<{ instance: string }>();
  const { user } = useContext(AuthContext);
  return <DashboardsList key={instance + ":" + user?.CODIGO} instance={instance} />;
}

function DashboardsList({ instance }: { instance: string }) {
  const router = useRouter();
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [request, setRequest] = useState(0);
  function refresh() {
    setLoading(true);
    setError(null);
    setRequest((current) => current + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    void getDashboards(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setDashboards(items);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : "Falha ao carregar os painéis.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [request]);

  const handleCreate = async () => {
    if (!name.trim() || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createDashboard({
        name: name.trim(),
        description: description.trim() || undefined,
      });
      setDialogOpen(false);
      setName("");
      setDescription("");
      router.push(`/${instance}/reports/dashboards/${created.id}`);
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : "Falha ao criar o painel.");
    } finally {
      setCreating(false);
    }
  };

  const [filters, setFilters] = useCrmQueryState<Record<string, string>>(
    "report-dashboards-list",
    {},
  );
  const filtered = dashboards.filter(
    (d) =>
      !filters.name ||
      normalizeReportSearch(d.name + " " + (d.description ?? "")).includes(
        normalizeReportSearch(filters.name),
      ),
  );
  return (
    <ReportPageShell
      instance={instance}
      category="Painéis e métricas"
      title="Painéis personalizados"
      description="Organize os painéis e suas métricas."
      actions={
        <>
          <Button onClick={() => router.push("/" + instance + "/reports/metrics")}>
            Gerenciar métricas
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => {
              setCreateError(null);
              setDialogOpen(true);
            }}
          >
            Novo painel
          </Button>
        </>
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
          {filters.name ? "Nenhum painel corresponde à busca." : "Nenhum painel cadastrado."}
        </div>
      ) : (
        <div className="ip-crud-record-list">
          {filtered.map((d) => (
            <article
              key={d.id}
              className="ip-crud-record flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <h2>{d.name}</h2>
                {d.description && <p className="text-sm text-[var(--ip-muted)]">{d.description}</p>}
                {d.items && (
                  <p className="text-xs text-[var(--ip-muted)]">{d.items.length} métrica(s)</p>
                )}
              </div>
              <Button
                variant="outlined"
                onClick={() => router.push(`/${instance}/reports/dashboards/${d.id}`)}
              >
                Abrir
              </Button>
            </article>
          ))}
        </div>
      )}
      <Dialog
        open={dialogOpen}
        onClose={() => {
          if (!creating) setDialogOpen(false);
        }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Novo painel</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 2 }}>
          {createError && <Alert severity="error">{createError}</Alert>}
          <TextField
            required
            label="Nome"
            value={name}
            onChange={(e) => setName(e.target.value)}
            fullWidth
            autoFocus
          />
          <TextField
            label="Descrição (opcional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            fullWidth
            multiline
            rows={2}
          />
        </DialogContent>
        <DialogActions>
          <Button disabled={creating} onClick={() => setDialogOpen(false)}>
            Cancelar
          </Button>
          <Button variant="contained" onClick={handleCreate} disabled={!name.trim() || creating}>
            {creating ? <CircularProgress size={18} /> : "Criar"}
          </Button>
        </DialogActions>
      </Dialog>
    </ReportPageShell>
  );
}
