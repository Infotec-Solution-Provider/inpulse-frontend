"use client";

import {
  Alert, Autocomplete, Button, CircularProgress, MenuItem, Table, TableBody, TableCell,
  TableContainer, TableHead, TablePagination, TableRow, TextField,
} from "@mui/material";
import { useEffect, useState } from "react";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import useCustomerBusinessFilterOptions from "@/lib/hooks/use-customer-business-filter-options";
import { OperationalIconButton, OperationalPanel, UiIcon } from "@/lib/ui-system";
import { queryContacts } from "./api";
import {
  CONTACT_COLUMNS, CONTACT_STATUSES, DEFAULT_CONTACT_COLUMNS, formatReplyTime, formatReportDate,
  ownerSummary, PILOT_OWNERS, resolvePeriod, validColumns, validatePeriod,
  type ContactColumn, type ContactFilters, type ContactResult, type ContactRow,
  type NamedView, type Sort, type ViewDefinition,
} from "./model";
import ViewToolbar from "./view-toolbar";

type PeriodMode = "current-month" | "last-30-days" | "custom";
type Option = { id: number; label: string };

const FIRST_ENTRY_SORT = { field: "firstInboundAt", direction: "desc" } satisfies Sort;
const BUILT_IN: NamedView = {
  name: "Novos contatos — Valéria e Simone",
  view: "new-contacts",
  filters: { period: "current-month" },
  columns: DEFAULT_CONTACT_COLUMNS,
  sort: FIRST_ENTRY_SORT,
};

function readPeriod(value: unknown): PeriodMode {
  return value === "current-month" || value === "last-30-days" ? value : "custom";
}

function readableId(name: string | null, id: number | null) {
  return name || (id === null ? "—" : `#${id}`);
}

function contactValue(row: ContactRow, column: ContactColumn) {
  switch (column) {
    case "contactName": return row.contactName || `Contato #${row.contactId}`;
    case "customerId": return row.customerId ? `#${row.customerId}` : "Sem vínculo";
    case "firstInboundAt": return formatReportDate(row.firstInboundAt);
    case "firstReplyAt": return formatReportDate(row.firstReplyAt);
    case "firstChannelName": return readableId(row.firstChannelName, row.firstChannelId);
    case "firstResponderName":
      if (row.firstReplyStatus === "none") return "Sem resposta humana";
      if (row.firstReplyStatus === "unidentified") return "Autoria não identificada";
      return readableId(row.firstResponderName, row.firstResponderId);
    case "firstReplySeconds": return formatReplyTime(row.firstReplySeconds);
    case "ownerName": return row.ownerId == null || row.ownerId <= 0
      ? "Sem responsável" : readableId(row.ownerName, row.ownerId);
    case "sectorName": return readableId(row.sectorName, row.sectorId);
    case "status": return CONTACT_STATUSES[row.status];
  }
}

function MultipleFilter({
  label, options, ids, onChange, disabled = false,
}: {
  label: string; options: Option[]; ids?: number[]; onChange: (ids: number[]) => void; disabled?: boolean;
}) {
  const selected = (ids ?? []).map((id) => options.find((option) => option.id === id) ?? { id, label: `#${id}` });
  const missing = selected.filter((entry) => !options.some((option) => option.id === entry.id));
  return (
    <Autocomplete
      multiple size="small" disableCloseOnSelect disabled={disabled}
      options={[...options, ...missing]} value={selected}
      getOptionKey={(option) => option.id}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      noOptionsText="Nenhuma opção"
      onChange={(_event, values) => onChange(values.map(({ id }) => id))}
      renderInput={(params) => <TextField {...params} label={label} />}
    />
  );
}

export default function NewContactsView({ instance, active }: { instance: string; active: boolean }) {
  const { channels = [], sectors = [] } = useWhatsappContext();
  const { options, error: operatorsError } = useCustomerBusinessFilterOptions({ includeCampaigns: false });
  const [filters, setFilters] = useState<ContactFilters>(() => resolvePeriod("current-month"));
  const [period, setPeriod] = useState<PeriodMode>("current-month");
  const [sort, setSort] = useState<Sort>(FIRST_ENTRY_SORT);
  const [columns, setColumns] = useState(DEFAULT_CONTACT_COLUMNS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [refresh, setRefresh] = useState(0);
  const [fetchState, setFetchState] = useState<{ key: string; result?: ContactResult; error?: string }>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState(filters);
  const [draftPeriod, setDraftPeriod] = useState(period);
  const [draftError, setDraftError] = useState("");

  const requestKey = JSON.stringify({ instance, filters, sort, page, pageSize, refresh });
  const result = requestKey === fetchState?.key ? fetchState.result : undefined;
  const error = requestKey === fetchState?.key ? fetchState.error : undefined;
  const loading = !result && !error;
  const presetFilters: Record<string, unknown> = { ...filters };
  if (period !== "custom") {
    delete presetFilters.from;
    delete presetFilters.to;
    presetFilters.period = period;
  }
  const ownerOptions = new Map<number, Option>(PILOT_OWNERS.map((option) => [option.id, option]));
  for (const row of options.operators) {
    if (row.CODIGO > 0) ownerOptions.set(row.CODIGO, {
      id: row.CODIGO, label: row.NOME || ownerOptions.get(row.CODIGO)?.label || `#${row.CODIGO}`,
    });
  }

  useEffect(() => {
    if (!active) return;
    const ctrl = new AbortController();
    void queryContacts(instance, filters, sort, page, pageSize, ctrl.signal)
      .then((items) => {
        if (ctrl.signal.aborted) return;
        const lastPage = Math.max(1, Math.ceil(items.total / pageSize));
        if (page > lastPage) setPage(lastPage);
        else setFetchState({ key: requestKey, result: items });
      })
      .catch((cause) => {
        if (!ctrl.signal.aborted) setFetchState({
          key: requestKey,
          error: cause instanceof Error ? cause.message : "Não foi possível consultar os novos contatos.",
        });
      });
    return () => ctrl.abort();
  }, [instance, filters, sort, page, pageSize, requestKey, active]);

  function updateDraft<K extends keyof ContactFilters>(key: K, value: ContactFilters[K]) {
    setDraft((old) => ({ ...old, [key]: value }));
    setDraftError("");
  }

  function applyDraft() {
    const dateRange = draftPeriod === "custom" ? { from: draft.from, to: draft.to } : resolvePeriod(draftPeriod);
    const invalid = validatePeriod(dateRange);
    if (invalid) {
      setDraftError(invalid);
      return;
    }
    setFilters({ ...draft, ...dateRange });
    setPeriod(draftPeriod);
    setPage(1);
    setDrawerOpen(false);
  }

  function applyPreset(preset: ViewDefinition) {
    const { period: savedPeriod, ...values } = preset.filters;
    const nextPeriod = readPeriod(savedPeriod);
    const nextFilters = values as unknown as ContactFilters;
    const dates = nextPeriod === "custom" ? nextFilters : resolvePeriod(nextPeriod);
    if (validatePeriod(dates)) {
      setDraftError("Esse filtro rápido tem um período inválido. Revise as datas para aplicar os filtros.");
      setDraft({ ...nextFilters, ...resolvePeriod("current-month") });
      setDraftPeriod("custom");
      setDrawerOpen(true);
      return;
    }
    setFilters({ ...nextFilters, ...dates });
    setPeriod(nextPeriod);
    setColumns(validColumns(preset.columns, CONTACT_COLUMNS, DEFAULT_CONTACT_COLUMNS));
    setSort({ field: "firstInboundAt", direction: preset.sort?.direction === "asc" ? "asc" : "desc" });
    setPage(1);
  }

  const summary = result ? [
    { label: "Novos contatos", count: result.total },
    ...ownerSummary(result.byOwner),
  ] : undefined;
  const extraFilters = Object.entries(filters).filter(([field, value]) =>
    field !== "from" && field !== "to" && value !== undefined,
  ).length;
  const dateRange = (date: string) => date.split("-").reverse().join("/");
  return (
    <section aria-label="Relatório de novos contatos" className="flex min-w-0 flex-col gap-3">
      <ViewToolbar
        leadingControls={
          <>
            <OperationalIconButton
              label="Filtros de novos contatos"
              tooltip={extraFilters ? `Filtros de novos contatos (${extraFilters})` : undefined}
              aria-expanded={drawerOpen}
              onClick={() => {
                setDraft(filters);
                setDraftPeriod(period);
                setDraftError("");
                setDrawerOpen(true);
              }}
            >
              <UiIcon name="filter" scale="toolbar" />
              {extraFilters > 0 && <span className="ip-icon-action-count" aria-hidden="true">{extraFilters}</span>}
            </OperationalIconButton>
            <span className="ip-muted text-sm">{dateRange(filters.from)} – {dateRange(filters.to)} · horário de Brasília</span>
            <OperationalIconButton
              label="Atualizar novos contatos" tooltip="Atualizar" disabled={loading}
              onClick={() => {
                if (period !== "custom") setFilters((old) => ({ ...old, ...resolvePeriod(period) }));
                setRefresh((revision) => revision + 1);
              }}
            >
              <UiIcon name="refresh" scale="toolbar" />
            </OperationalIconButton>
          </>
        }
        instance={instance} builtIn={BUILT_IN}
        definition={{ view: "new-contacts", filters: presetFilters, columns, sort }}
        exportFilters={{ ...filters }}
        columnLabels={CONTACT_COLUMNS} sortFields={["firstInboundAt"]}
        total={result?.total ?? 0} exportDisabled={!result}
        onApply={applyPreset}
        onLayout={(nextColumns, nextSort) => {
          setColumns(validColumns(nextColumns, CONTACT_COLUMNS, DEFAULT_CONTACT_COLUMNS));
          if (sort.direction !== nextSort?.direction) {
            setSort({ field: "firstInboundAt", direction: nextSort?.direction ?? "desc" });
            setPage(1);
          }
        }}
      />
      {summary && (
        <div aria-label="Resumo dos novos contatos" className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {summary.map(({ label, count }) => <div className="ip-crud-table p-3" key={label}>
            <div className="ip-muted text-sm">{label}</div>
            <strong className="block text-xl font-semibold tabular-nums">{count.toLocaleString("pt-BR")}</strong>
          </div>)}
        </div>
      )}
      {result && <span className="ip-muted text-xs">Posição consultada em {formatReportDate(result.queriedAt)}</span>}
      {error && <Alert severity="error" action={<Button color="inherit" onClick={() => setRefresh((revision) => revision + 1)}>Tentar novamente</Button>}>{error}</Alert>}
      {loading && <div className="flex items-center gap-3 p-4" role="status"><CircularProgress size={24} /> Carregando novos contatos…</div>}
      {result && (
        <div className="ip-crud-table">
          <TableContainer className="w-full overflow-auto">
            <Table aria-label="Novos contatos" sx={{ minWidth: 620 }}>
              <TableHead>
                <TableRow>{columns.map((column) => <TableCell key={column}>{CONTACT_COLUMNS[column]}</TableCell>)}</TableRow>
              </TableHead>
              <TableBody>
                {result.rows.length === 0 && (
                  <TableRow><TableCell colSpan={columns.length} align="center">Nenhum novo contato no recorte.</TableCell></TableRow>
                )}
                {result.rows.map((row) => (
                  <TableRow key={row.contactId} hover>
                    {columns.map((column) => (
                      <TableCell key={column} data-label={CONTACT_COLUMNS[column]}>{contactValue(row, column)}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div" count={result.total} page={page - 1} rowsPerPage={pageSize}
            labelRowsPerPage="Por página" rowsPerPageOptions={[10, 25, 50, 100]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
            onPageChange={(_event, next) => setPage(next + 1)}
            onRowsPerPageChange={(event) => {
              setPageSize(Number(event.target.value));
              setPage(1);
            }}
          />
        </div>
      )}
      <OperationalPanel
        open={drawerOpen} title="Filtros de novos contatos" width={720} onClose={() => setDrawerOpen(false)}
        footer={<>
          <Button onClick={() => setDrawerOpen(false)}>Cancelar</Button>
          <Button onClick={() => {
            setDraft(resolvePeriod("current-month"));
            setDraftPeriod("current-month");
            setDraftError("");
          }}>Limpar filtros</Button>
          <Button variant="contained" onClick={applyDraft}>Aplicar filtros</Button>
        </>}
      >
        {draftError && <Alert severity="error" sx={{ mb: 2 }}>{draftError}</Alert>}
        {operatorsError && <Alert severity="warning" sx={{ mb: 2 }}>A lista completa de operadores está indisponível.</Alert>}
        <div className="ip-crud-grid">
          <TextField select size="small" label="Período" value={draftPeriod}
            onChange={(event) => {
              const next = readPeriod(event.target.value);
              setDraftPeriod(next);
              if (next !== "custom") setDraft((old) => ({ ...old, ...resolvePeriod(next) }));
              setDraftError("");
            }}>
            <MenuItem value="current-month">Este mês</MenuItem>
            <MenuItem value="last-30-days">Últimos 30 dias</MenuItem>
            <MenuItem value="custom">Personalizado</MenuItem>
          </TextField>
          <TextField size="small" type="date" label="De" value={draft.from} slotProps={{ inputLabel: { shrink: true } }}
            onChange={(event) => { setDraftPeriod("custom"); updateDraft("from", event.target.value); }} />
          <TextField size="small" type="date" label="Até" value={draft.to} slotProps={{ inputLabel: { shrink: true } }}
            onChange={(event) => { setDraftPeriod("custom"); updateDraft("to", event.target.value); }} />
          <MultipleFilter
            label="Canal de entrada" ids={draft.firstChannelIds}
            options={channels.map(({ id, name }) => ({ id, label: name || `#${id}` }))}
            onChange={(values) => updateDraft("firstChannelIds", values.length ? values : undefined)}
          />
          <MultipleFilter label="Setor atual ou último" ids={draft.sectorIds}
            options={sectors.map(({ id, name }) => ({ id, label: name || `#${id}` }))}
            onChange={(values) => updateDraft("sectorIds", values.length ? values : undefined)} />
          <MultipleFilter label="Responsável atual ou último" ids={draft.ownerIds}
            options={[...ownerOptions.values()]} disabled={draft.ownership === "unassigned"}
            onChange={(values) => updateDraft("ownerIds", values.length ? values : undefined)} />
          <MultipleFilter label="Quem respondeu primeiro" ids={draft.firstResponderIds}
            options={[...ownerOptions.values()]}
            onChange={(values) => updateDraft("firstResponderIds", values.length ? values : undefined)} />
          <TextField select size="small" label="Atribuição" value={draft.ownership ?? ""}
            onChange={(event) => {
              const selection = event.target.value;
              setDraft((old) => ({
                ...old,
                ownership: selection === "assigned" || selection === "unassigned" ? selection : undefined,
                ownerIds: selection === "unassigned" ? undefined : old.ownerIds,
              }));
            }}>
            <MenuItem value="">Todas</MenuItem>
            <MenuItem value="assigned">Com responsável</MenuItem>
            <MenuItem value="unassigned">Sem responsável</MenuItem>
          </TextField>
          <TextField select size="small" label="Situação da conversa" value={draft.status ?? ""}
            onChange={(event) => updateDraft("status", (event.target.value || undefined) as ContactFilters["status"])}>
            <MenuItem value="">Todas</MenuItem>
            {Object.entries(CONTACT_STATUSES).map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Vínculo com o CRM" value={draft.linked === undefined ? "" : String(draft.linked)}
            onChange={(event) => updateDraft("linked", event.target.value === "" ? undefined : event.target.value === "true")}>
            <MenuItem value="">Todos</MenuItem>
            <MenuItem value="true">Com vínculo</MenuItem>
            <MenuItem value="false">Sem vínculo</MenuItem>
          </TextField>
        </div>
      </OperationalPanel>
    </section>
  );
}
