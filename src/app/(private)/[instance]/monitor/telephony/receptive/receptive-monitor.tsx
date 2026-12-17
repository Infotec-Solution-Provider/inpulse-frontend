"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Alert, Button, Checkbox, Chip, FormControlLabel, MenuItem, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup,
} from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { MonitorEmptyState, MonitorRefreshActions } from "@/lib/ui-system";
import { useWhatsappContext } from "../../../whatsapp-context";
import ReadonlyCustomerPanel from "../../(components)/readonly-customer-panel";
import { loadCrmMonitorOptions } from "../../customers/crm-monitor-data";
import { MonitorPageControls } from "../../(components)/monitor-pagination";
import TelephonyLookupDialog, { type LookupPageRequest } from "../components/lookup-dialog";
import {
  displayReceptiveDate, exportReceptive, receptiveError,
  type ReceptiveCall, type ReceptiveFilters,
} from "./receptive-api";
import useReceptiveData from "./use-receptive-data";

const initialFilters: ReceptiveFilters = { view: "received" };
const totalLabel = new Intl.NumberFormat("pt-BR");

function ReceptiveTable({
  items, missed, openCustomer,
}: {
  items: ReceptiveCall[];
  missed: boolean;
  openCustomer: (id: number) => void;
}) {
  return (
    <div className="w-full overflow-auto rounded-lg border border-[var(--ip-border)]">
      <Table size="small" aria-label={missed ? "Perdas registradas" : "Chamadas receptivas"}>
        <TableHead>
          <TableRow>
            <TableCell>{missed ? "Data do registro" : "Entrada"}</TableCell>
            {!missed && <TableCell>Finalização</TableCell>}
            <TableCell>Operador</TableCell>
            {!missed && <TableCell>Cliente</TableCell>}
            <TableCell>Telefone</TableCell>
            {!missed && <>
              <TableCell>Situação</TableCell>
              <TableCell>Resultado</TableCell>
              <TableCell>Ação</TableCell>
              <TableCell>Excesso de tempo</TableCell>
            </>}
            <TableCell>{missed ? "Motivo" : "Observação"}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map(call => (
            <TableRow key={call.id} hover>
              <TableCell sx={{ whiteSpace: "nowrap" }}>{displayReceptiveDate(call.receivedAt)}</TableCell>
              {!missed && <TableCell sx={{ whiteSpace: "nowrap" }}>{displayReceptiveDate(call.finishedAt)}</TableCell>}
              <TableCell>{call.operatorName || (call.operatorId ? `#${call.operatorId}` : "Não identificado")}</TableCell>
              {!missed && <TableCell>
                {call.customerId ? (
                  <Button variant="text" size="small" onClick={() => openCustomer(call.customerId!)}>
                    {call.customerName || `#${call.customerId}`}
                  </Button>
                ) : "Sem vínculo"}
              </TableCell>}
              <TableCell sx={{ whiteSpace: "nowrap" }}>{call.phone || "Não informado"}</TableCell>
              {!missed && <>
                <TableCell>
                  <Chip
                    size="small"
                    variant="outlined"
                    color={call.finishedAt ? "success" : "default"}
                    label={call.finishedAt ? "Finalizada" : "Sem finalização registrada"}
                  />
                </TableCell>
                <TableCell>{call.result || "—"}</TableCell>
                <TableCell>{call.action || "—"}</TableCell>
                <TableCell>
                  {call.exceeded
                    ? <Chip size="small" color="warning" label={call.exceededTime ? `Excedeu ${call.exceededTime}` : "Excedeu"} />
                    : call.exceeded === false ? "Não excedeu" : "—"}
                </TableCell>
              </>}
              <TableCell sx={{ minWidth: 160, maxWidth: 320, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
                {call.observation || "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ScopedReceptiveMonitor({ instance, userId }: { instance: string; userId: number }) {
  const [filters, setFilters] = useState(initialFilters);
  const [draft, setDraft] = useState(initialFilters);
  const [operatorLabels, setOperatorLabels] = useState<Record<number, string>>({});
  const [lookupOpen, setLookupOpen] = useState(false);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const downloadRequest = useRef<AbortController | null>(null);
  const lookupPage = useCallback((request: LookupPageRequest) => loadCrmMonitorOptions(instance, "operators", request), [instance]);
  const query = useReceptiveData({
    instance, filters, page, pageSize, autoRefresh, paused: lookupOpen || customerId !== null,
    onPageOverflow: setPage,
  });
  const missed = filters.view === "missed";
  const result = query.result;
  const summary = result?.summary;
  const defaultDay = query.referenceDate ?? "";
  const operator = draft.operatorId ? {
    id: String(draft.operatorId), label: operatorLabels[draft.operatorId] || `Operador #${draft.operatorId}`,
  } : null;
  const updatedLabel = query.lastUpdatedAt && new Date(query.lastUpdatedAt).toLocaleTimeString("pt-BR");

  useEffect(() => {
    try {
      localStorage.setItem(`monitor_tab:v1:${encodeURIComponent(instance)}:${userId}`, "telephony/receptive");
    } catch { /* Storage is optional. */ }
    return () => downloadRequest.current?.abort();
  }, [instance, userId]);

  function updateFilters(next: ReceptiveFilters) {
    downloadRequest.current?.abort();
    downloadRequest.current = null;
    setExporting(false);
    setExportError(null);
    setFormError(null);
    setPage(1);
    setDraft(next);
    setFilters(next);
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const from = draft.from ?? defaultDay;
    const to = draft.to ?? defaultDay;
    if (!from || !to || from > to) {
      setFormError("Informe um período válido, com data final igual ou posterior à inicial.");
      return;
    }
    updateFilters({ ...draft, from, to });
  }

  function changeView(view: ReceptiveFilters["view"]) {
    const { from, to, operatorId } = filters;
    updateFilters({ view, from, to, operatorId });
  }

  function clearFilters() {
    updateFilters({ view: filters.view });
  }

  async function download() {
    const request = new AbortController();
    downloadRequest.current = request;
    setExporting(true);
    setExportError(null);
    try {
      await exportReceptive(instance, {
        ...filters, from: filters.from ?? defaultDay, to: filters.to ?? defaultDay,
      }, request.signal);
    } catch (error) {
      if (!request.signal.aborted)
        setExportError(receptiveError(error, "Não foi possível exportar o recorte. Tente novamente."));
    } finally {
      if (downloadRequest.current === request) {
        setExporting(false);
        downloadRequest.current = null;
      }
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-[1600px] min-w-0 flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="ip-page-header min-w-0">
          <div>
            <Button
              component={Link}
              href={`/${encodeURIComponent(instance)}/monitor/telephony`}
              prefetch={false}
              size="small"
              sx={{ px: 0, textTransform: "none" }}
            >
              Agenda telefônica
            </Button>
            <h1>Chamadas receptivas</h1>
            <p className="ip-muted mt-1 text-sm" role="status">
              {query.busy ? "Atualizando…" : autoRefresh ? "Atualização a cada 30 segundos" : "Atualização automática pausada"}
              {updatedLabel && ` · Consulta às ${updatedLabel}`}
            </p>
          </div>
        </div>
        <MonitorRefreshActions
          autoRefresh={autoRefresh}
          busy={query.busy}
          retrySeconds={query.retrySeconds}
          onToggle={() => setAutoRefresh(current => !current)}
          onRefresh={query.refresh}
        />
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ToggleButtonGroup
          exclusive value={filters.view} size="small" aria-label="Visão do receptivo"
          onChange={(_event, value: ReceptiveFilters["view"] | null) => value && changeView(value)}
        >
          <ToggleButton value="received">Recebidas</ToggleButton>
          <ToggleButton value="missed">Perdas registradas</ToggleButton>
        </ToggleButtonGroup>
        <Button
          variant="outlined" size="small" disabled={!result?.items.length || exporting || query.busy}
          onClick={() => void download()}
        >
          {exporting ? "Exportando…" : "Exportar CSV"}
        </Button>
      </div>

      <form
        onSubmit={apply}
        aria-label="Filtros do receptivo"
        className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--ip-border)] p-3"
      >
        <TextField
          type="date" label="Período de" size="small"
          value={draft.from ?? defaultDay} slotProps={{ inputLabel: { shrink: true } }}
          onChange={event => setDraft(current => ({ ...current, from: event.target.value }))}
        />
        <TextField
          type="date" label="Período até" size="small"
          value={draft.to ?? defaultDay} slotProps={{ inputLabel: { shrink: true } }}
          onChange={event => setDraft(current => ({ ...current, to: event.target.value }))}
        />
        <Button size="small" variant="outlined" onClick={() => setLookupOpen(true)} aria-haspopup="dialog">
          {operator?.label ?? "Selecionar operador"}
        </Button>
        {!missed && <>
          <TextField
            select size="small" label="Situação" value={draft.status ?? "all"} sx={{ minWidth: 210 }}
            onChange={event => setDraft(current => ({ ...current, status: event.target.value as ReceptiveFilters["status"] }))}
          >
            <MenuItem value="all">Todas</MenuItem>
            <MenuItem value="finished">Finalizada</MenuItem>
            <MenuItem value="unfinished">Sem finalização registrada</MenuItem>
          </TextField>
          <TextField
            select size="small" label="Identificação" value={draft.customerLink ?? "all"} sx={{ minWidth: 155 }}
            onChange={event => setDraft(current => ({ ...current, customerLink: event.target.value as ReceptiveFilters["customerLink"] }))}
          >
            <MenuItem value="all">Todos os registros</MenuItem>
            <MenuItem value="linked">Com cliente vinculado</MenuItem>
            <MenuItem value="unlinked">Sem cliente vinculado</MenuItem>
          </TextField>
          <FormControlLabel
            label="Só com excesso de tempo"
            control={<Checkbox
              size="small" checked={Boolean(draft.exceededOnly)}
              onChange={event => setDraft(current => ({ ...current, exceededOnly: event.target.checked }))}
            />}
          />
        </>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="contained" size="small">Aplicar filtros</Button>
          <Button type="button" size="small" onClick={clearFilters}>Limpar filtros</Button>
        </div>
      </form>

      {formError && <Alert severity="warning">{formError}</Alert>}
      {query.error && <Alert severity="error">{query.error}</Alert>}
      {exportError && <Alert severity="error">{exportError}</Alert>}
      {missed && (
        <p className="ip-muted text-sm">
          Perdas registradas no módulo Receptivo, conforme a data e o motivo informados no CRM.
        </p>
      )}
      {result && (
        <p className="ip-muted flex flex-wrap gap-4 text-sm" aria-label="Indicadores do receptivo">
          <span><strong>{totalLabel.format(result.totalCount)}</strong> registros no recorte</span>
          {!missed && summary && <>
            <span><strong>{totalLabel.format(summary.finishedCount)}</strong> finalizadas</span>
            <span><strong>{totalLabel.format(summary.unfinishedCount)}</strong> sem finalização</span>
            <span><strong>{totalLabel.format(summary.unlinkedCount)}</strong> sem cliente vinculado</span>
          </>}
        </p>
      )}
      {result?.items.length ? <ReceptiveTable items={result.items} missed={missed} openCustomer={setCustomerId} /> : null}
      {result && !result.items.length && (
        <MonitorEmptyState
          title="Nenhum registro no período"
          description="Revise o período e os filtros para consultar outros registros."
        />
      )}
      {result && result.totalCount > 0 && (
        <MonitorPageControls
          page={page} setPage={setPage} totalCount={result.totalCount} pageSize={pageSize} isLoading={query.busy}
          setPageSize={value => { setPageSize(value); setPage(1); }}
        />
      )}
      {lookupOpen && (
        <TelephonyLookupDialog
          title="Selecionar operador" multiple={false}
          initialSelection={operator ? [operator] : []}
          loadPage={lookupPage}
          onConfirm={([choice]) => {
            const id = choice ? Number(choice.id) : undefined;
            if (choice && id) setOperatorLabels(current => ({ ...current, [id]: choice.label }));
            setDraft(current => ({ ...current, operatorId: id }));
            setLookupOpen(false);
          }}
          onClose={() => setLookupOpen(false)}
        />
      )}
      {customerId !== null && <ReadonlyCustomerPanel id={customerId} onClose={() => setCustomerId(null)} />}
    </section>
  );
}

export default function ReceptiveMonitor() {
  const { instance, token, user } = useAuthContext();
  const { loaded, parameters } = useWhatsappContext();
  if (!loaded || !token || !user || !instance) return <p role="status" className="p-5">Carregando permissões…</p>;
  if (user.NIVEL !== "ADMIN" || !isFeatureEnabled(parameters, FEATURE_FLAGS.telephonyMonitoring))
    return <p role="alert" className="p-5">Monitoria de telefonia indisponível para este perfil.</p>;
  return (
    <ScopedReceptiveMonitor
      key={JSON.stringify([instance, user.CODIGO, user.SETOR])} instance={instance} userId={user.CODIGO}
    />
  );
}
