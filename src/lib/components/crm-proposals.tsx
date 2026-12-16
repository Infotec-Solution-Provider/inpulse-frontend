"use client";
import { useAuthContext } from "@/app/auth-context";
import CrmProposalsClient, {
  type Proposal,
  type ProposalEvent,
  type ProposalFilters,
  type ProposalList,
} from "@/lib/sdk-local/crm-proposals.client";
import {
  CrmPage,
  CrmToolbar,
  FilterChipBar,
  OperationalIconButton,
  OperationalPanel,
  UiIcon,
} from "@/lib/ui-system";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import {
  Alert,
  Box,
  Button,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { Printer } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { getCustomerSegmentsError } from "@/lib/customer-segments-error";

const proposalPageSize = 50;
const proposalFields = [
  ["from", "Data inicial", "date"],
  ["to", "Data final", "date"],
  ["customerId", "Código do cliente", "number"],
  ["erp", "Código ERP", "text"],
  ["operatorId", "Código do operador", "number"],
  ["campaignId", "Código da campanha", "number"],
] as const;
const proposalStatuses = {
  all: "Todas",
  open: "Abertas",
  closed: "Fechadas",
  cancelled: "Canceladas",
};
const proposalActions = [
  ["UPDATE", "Alterar", "edit"],
  ["CANCEL", "Cancelar", "clear"],
  ["DELETE", "Excluir", "delete"],
] as const;

function displayDate(date: string) {
  return date.split("-").reverse().join("/");
}

function proposalErrorMessage(error: unknown) {
  const detail = getCustomerSegmentsError(error);
  if (detail.status === 409)
    return "A proposta mudou ou possui vínculos. Recarregue e confira o histórico.";
  if (detail.status === 400) return "Confira o período, os códigos, o valor e a justificativa.";
  if (detail.status === 403) return "Acesso restrito a administradores.";
  return "Não foi possível concluir. Recarregue antes de repetir.";
}
export default function CrmProposalsPage() {
  const { instance, token, user } = useAuthContext();
  const api = useMemo(
    () =>
      token
        ? new CrmProposalsClient(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002", {
            instance,
            token,
          })
        : null,
    [instance, token],
  );
  if (user?.NIVEL !== "ADMIN")
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Acesso restrito à supervisão administrativa.
      </Alert>
    );
  return api ? (
    <ProposalPanel key={`${instance}:${user.CODIGO}:${token}`} api={api} />
  ) : (
    <Alert severity="info" sx={{ m: 3 }}>
      Aguarde a sessão.
    </Alert>
  );
}
export function ProposalPanel({ api }: { api: CrmProposalsClient }) {
  const today = new Date().toLocaleDateString("en-CA");
  const [draft, setDraft] = useState<ProposalFilters>({
    from: today.slice(0, 7) + "-01",
    to: today,
    status: "all",
    page: 1,
  });
  const [filters, setFilters] = useState(draft),
    [data, setData] = useState<ProposalList | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const filterFormId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Proposal | null>(null),
    [action, setAction] = useState<"UPDATE" | "CANCEL" | "DELETE">("UPDATE"),
    [value, setValue] = useState(""),
    [reason, setReason] = useState(""),
    [blocked, setBlocked] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false),
    [historyId, setHistoryId] = useState(""),
    [historyError, setHistoryError] = useState(""),
    [events, setEvents] = useState<ProposalEvent[] | null>(null),
    [report, setReport] = useState<string | null>(null);
  const active = useRef(true),
    sequence = useRef(0),
    submitting = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      sequence.current++;
    };
  }, []);
  async function refresh(f = filters) {
    const seq = ++sequence.current;
    setBusy(true);
    setError("");
    try {
      const result = await api.list(f);
      if (active.current && seq === sequence.current) {
        setData(result);
        setBlocked(false);
      }
    } catch (e) {
      if (active.current && seq === sequence.current) {
        setData(null);
        setError(proposalErrorMessage(e));
      }
    } finally {
      if (active.current && seq === sequence.current) setBusy(false);
    }
  }
  useEffect(() => {
    void refresh(filters);
  }, [filters]); // panel remounts when its immutable session changes
  async function mutate() {
    if (!selected || submitting.current || blocked) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await api.change(selected.id, {
        operationId: crypto.randomUUID(),
        version: selected.version,
        action,
        ...(action === "UPDATE" ? { value: value.replace(",", ".") } : {}),
        reason,
      });
      if (!active.current) return;
      setSelected(null);
      await refresh();
    } catch (e) {
      if (!active.current) return;
      setBlocked(true);
      setError(proposalErrorMessage(e));
    } finally {
      submitting.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function showHistory(id: number) {
    setHistoryId(String(id));
    setHistoryOpen(true);
    setEvents(null);
    setHistoryError("");
    setBusy(true);
    try {
      const result = await api.history(id);
      if (active.current) setEvents(result);
    } catch (e) {
      if (active.current) setHistoryError(proposalErrorMessage(e));
    } finally {
      if (active.current) setBusy(false);
    }
  }
  function closeHistory() {
    if (busy) return;
    setHistoryOpen(false);
  }
  async function showReport() {
    setBusy(true);
    try {
      const html = await api.report(
        process.env.NEXT_PUBLIC_REPORTS_URL || "http://localhost:8006",
        filters,
      );
      if (active.current) setReport(html);
    } catch {
      if (active.current) setError("Relatório indisponível. Revise filtros e valores legados.");
    } finally {
      if (active.current) setBusy(false);
    }
  }
  const openAction = (row: Proposal, next: typeof action) => {
    setSelected(row);
    setAction(next);
    setValue(row.value);
    setReason("");
  };
  function openFilters() {
    setDraft(filters);
    setFiltersOpen(true);
  }
  const appliedFilters = [
    ...proposalFields
      .filter(([, , type]) => type !== "date")
      .map(([key, label]) => ({
        key,
        label,
        value: filters[key],
        reset: undefined,
      })),
    {
      key: "status" as const,
      label: "Situação",
      value: Object.entries(proposalStatuses).find(
        ([value]) => value !== "all" && value === filters.status,
      )?.[1],
      reset: "all",
    },
  ].filter(({ value }) => Boolean(value));

  return (
    <CrmPage
      title="Gestão de propostas"
      breadcrumbs={[{ label: "Usuários" }, { label: "Vendas" }, { label: "Propostas" }]}
      actions={
        <Button
          variant="contained"
          startIcon={<UiIcon icon={Printer} />}
          disabled={busy || !data}
          onClick={showReport}
        >
          Relatório para impressão
        </Button>
      }
    >
      <CrmToolbar>
        <form
          className="ip-crud-search"
          onSubmit={(event) => {
            event.preventDefault();
            setFilters((current) => ({ ...current, erp: search || undefined, page: 1 }));
          }}
        >
          <TextField
            label="Buscar por código ERP"
            size="small"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <OperationalIconButton label="Buscar propostas" type="submit" disabled={busy}>
            <UiIcon name="search" scale="toolbar" />
          </OperationalIconButton>
        </form>
        <OperationalIconButton label="Filtros de propostas" onClick={openFilters} disabled={busy}>
          <UiIcon name="filter" scale="toolbar" />
        </OperationalIconButton>
        <OperationalIconButton
          label="Atualizar lista"
          onClick={() => void refresh()}
          disabled={busy}
        >
          <UiIcon name="refresh" scale="toolbar" />
        </OperationalIconButton>
        <Button
          variant="outlined"
          startIcon={<UiIcon name="clock" />}
          disabled={busy}
          onClick={() => {
            setHistoryId("");
            setEvents(null);
            setHistoryError("");
            setHistoryOpen(true);
          }}
        >
          Histórico por código
        </Button>
      </CrmToolbar>
      <Stack direction="row" alignItems="center" gap={1} useFlexGap flexWrap="wrap">
        <Chip
          size="small"
          label={`Ligação: ${displayDate(filters.from)} a ${displayDate(filters.to)}`}
        />
        <FilterChipBar
          items={appliedFilters.map(({ key, label, value, reset }) => ({
            key,
            label: `${label}: ${value}`,
            onDelete: () => {
              if (key === "erp") setSearch("");
              setFilters((current) => ({ ...current, [key]: reset, page: 1 }));
            },
          }))}
          onShowAll={openFilters}
        />
      </Stack>
      <OperationalPanel
        open={filtersOpen}
        title="Filtros de propostas"
        description="Selecione o período da ligação."
        onClose={() => setFiltersOpen(false)}
        footer={
          <>
            <Button onClick={() => setFiltersOpen(false)}>Cancelar</Button>
            <Button type="submit" form={filterFormId} variant="contained" disabled={busy}>
              Aplicar filtros
            </Button>
          </>
        }
      >
        <Box
          component="form"
          id={filterFormId}
          onSubmit={(event) => {
            event.preventDefault();
            setFilters({ ...draft, page: 1 });
            setSearch(draft.erp ?? "");
            setFiltersOpen(false);
          }}
        >
          <Stack gap={2}>
            {proposalFields.map(([key, label, type]) => (
              <TextField
                key={key}
                size="small"
                label={label}
                type={type}
                required={type === "date"}
                value={draft[key] ?? ""}
                onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                slotProps={type === "date" ? { inputLabel: { shrink: true } } : undefined}
              />
            ))}
            <TextField
              select
              size="small"
              label="Situação"
              value={draft.status}
              onChange={(event) => setDraft({ ...draft, status: event.target.value })}
            >
              {Object.entries(proposalStatuses).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </Box>
      </OperationalPanel>
      {error && !selected && <Alert severity="error">{error}</Alert>}
      {data && !data.capability.writable && (
        <Alert severity="warning">{data.capability.reason}</Alert>
      )}
      {blocked && (
        <Alert severity="warning">
          Recarregue os dados e confira o histórico antes de realizar outra alteração.
        </Alert>
      )}
      {busy && !selected && !historyOpen && <LinearProgress aria-label="Carregando propostas" />}
      <TableContainer className="ip-crud-table" component={Paper} variant="outlined">
        <Table aria-label="Propostas" size="small">
          <TableHead>
            <TableRow>
              {[
                "Código",
                "Cliente / ERP",
                "Ligação",
                "Campanha",
                "Operador",
                "Situação",
                "Valor (R$)",
                "Ações",
              ].map((h) => (
                <TableCell key={h}>{h}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.data.map((row) => (
              <TableRow key={row.id} hover>
                <TableCell data-label="Código">{row.id}</TableCell>
                <TableCell data-label="Cliente / ERP">
                  <span>
                    {row.customerName ?? `Cliente #${row.customerId}`} / {row.erp ?? "—"}
                  </span>
                </TableCell>
                <TableCell data-label="Ligação">{row.calledAt ?? "—"}</TableCell>
                <TableCell data-label="Campanha">{row.campaignName ?? "—"}</TableCell>
                <TableCell data-label="Operador">{row.operatorName ?? "—"}</TableCell>
                <TableCell data-label="Situação">
                  {row.status === "CANCELADA"
                    ? "Cancelada"
                    : Number(row.closed)
                      ? "Fechada"
                      : "Aberta"}
                </TableCell>
                <TableCell data-label="Valor (R$)">{row.value}</TableCell>
                <TableCell data-label="Ações">
                  <Stack direction="row" useFlexGap flexWrap="wrap">
                    <OperationalIconButton
                      label={`Histórico da proposta ${row.id}`}
                      tooltip="Histórico"
                      onClick={() => showHistory(row.id)}
                      disabled={busy}
                    >
                      <UiIcon name="clock" />
                    </OperationalIconButton>
                    {proposalActions.map(([a, label, icon]) => (
                      <OperationalIconButton
                        key={a}
                        label={`${label} proposta ${row.id}`}
                        tooltip={label}
                        disabled={
                          busy ||
                          blocked ||
                          !data.capability.writable ||
                          row.status !== "ATIVA" ||
                          !!Number(row.closed)
                        }
                        onClick={() => openAction(row, a)}
                      >
                        <UiIcon name={icon} />
                      </OperationalIconButton>
                    ))}
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
            {data?.data.length === 0 && !busy && (
              <TableRow>
                <TableCell colSpan={8}>Nenhuma proposta encontrada.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        count={-1}
        page={(filters.page ?? 1) - 1}
        rowsPerPage={proposalPageSize}
        rowsPerPageOptions={[]}
        labelDisplayedRows={({ page }) => `Página ${page + 1}`}
        getItemAriaLabel={(type) => (type === "next" ? "Próxima página" : "Página anterior")}
        onPageChange={(_, page) => setFilters((current) => ({ ...current, page: page + 1 }))}
        disabled={busy}
        slotProps={{ actions: { nextButton: { disabled: busy || !data?.hasMore } } }}
      />
      <Dialog
        open={!!selected}
        onClose={() => {
          if (!busy) setSelected(null);
        }}
        fullWidth
      >
        <DialogTitle>
          {action === "UPDATE" ? "Alterar" : action === "CANCEL" ? "Cancelar" : "Excluir"} proposta{" "}
          {selected?.id}
        </DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error} Feche esta janela e confira o histórico antes de repetir.
            </Alert>
          )}
          <Typography sx={{ mb: 2 }}>
            Cliente: {selected?.customerName} · Valor atual: R$ {selected?.value}.{" "}
            {action === "DELETE"
              ? "O registro será excluído; a auditoria preservará os dados anteriores."
              : action === "CANCEL"
                ? "A proposta passará para Cancelada."
                : "Somente o valor será alterado."}
          </Typography>
          {action === "UPDATE" && (
            <TextField
              fullWidth
              label="Novo valor (R$)"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              disabled={busy || blocked}
              sx={{ my: 1 }}
            />
          )}
          <TextField
            fullWidth
            label="Justificativa"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={busy || blocked}
            slotProps={{ htmlInput: { maxLength: 250 } }}
          />
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setSelected(null)}>
            Voltar
          </Button>
          <Button
            variant="contained"
            color={action === "UPDATE" ? "primary" : "error"}
            disabled={
              busy ||
              blocked ||
              !reason.trim() ||
              (action === "UPDATE" && !/^(?:0|[1-9]\d{0,9})(?:[.,]\d{1,2})?$/.test(value))
            }
            onClick={mutate}
          >
            Confirmar
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={historyOpen} onClose={closeHistory} fullWidth maxWidth="sm">
        <DialogTitle>Histórico de propostas</DialogTitle>
        <DialogContent>
          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              void showHistory(Number(historyId));
            }}
            sx={{ display: "flex", gap: 1, alignItems: "center", pt: 1, mb: 2 }}
          >
            <TextField
              label="Código da proposta"
              size="small"
              type="number"
              value={historyId}
              onChange={(event) => {
                setHistoryId(event.target.value);
                setEvents(null);
                setHistoryError("");
              }}
              disabled={busy}
              slotProps={{ htmlInput: { min: 1 } }}
              required
              sx={{ flex: 1, minWidth: 0 }}
            />
            <Button variant="outlined" type="submit" disabled={busy || !historyId}>
              Consultar
            </Button>
          </Box>
          {busy && <LinearProgress aria-label="Carregando histórico" />}
          {historyError && <Alert severity="error">{historyError}</Alert>}
          {events?.length === 0 ? (
            <Typography>
              Nenhum evento web registrado. Alterações anteriores à auditoria não são reconstruídas.
            </Typography>
          ) : (
            events?.map((e) => (
              <Box key={e.operation_id} sx={{ borderBottom: 1, borderColor: "divider", py: 1 }}>
                <Typography>
                  {e.created_at} · {e.action} · Operador {e.actor_id}
                </Typography>
                <Typography>
                  R$ {e.old_value || "—"} → R$ {e.new_value || "—"} · {e.old_status || "—"} →{" "}
                  {e.new_status || "—"}
                </Typography>
                <Typography>{e.reason}</Typography>
              </Box>
            ))
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeHistory} disabled={busy}>
            Fechar
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={report !== null} onClose={() => setReport(null)} fullWidth maxWidth="xl">
        <DialogTitle>Relatório de propostas</DialogTitle>
        <DialogContent>
          <iframe
            title="Relatório de propostas"
            sandbox="allow-modals allow-same-origin"
            srcDoc={report || ""}
            style={{ width: "100%", height: "65vh", border: 0 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReport(null)}>Fechar</Button>
          <Button
            onClick={() => {
              const frame = document.querySelector<HTMLIFrameElement>(
                'iframe[title="Relatório de propostas"]',
              );
              frame?.contentWindow?.print();
            }}
          >
            Imprimir / salvar em PDF
          </Button>
        </DialogActions>
      </Dialog>
    </CrmPage>
  );
}
