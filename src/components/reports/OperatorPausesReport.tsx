"use client";

import { useMemo, useState } from "react";
import { Alert, Checkbox, FormControlLabel, Tab, Tabs, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { OperatorHistoryCoverageNotice } from "./OperatorHistoryCoverageNotice";
import { ReportResultTable } from "./ReportResults";
import { ReportExecutionStatus, ReportFilterPanel, ReportPageShell } from "./ReportWorkflow";
import { SearchableEntityFilter } from "./SearchableEntityFilter";
import { REPORT_CATALOG } from "@/lib/reports/catalog";
import { downloadReportCsv, reportPeriodLabel } from "@/lib/reports/filters";
import {
  defaultPauseFilters,
  operatorPausesApi,
  validatePauseFilters,
  type PauseFilters,
  type PauseResult,
  type PauseSource,
  type PauseView,
} from "@/lib/reports/operator-pauses";
import { useDelphiOperatorHistoryEnabled } from "@/lib/reports/operator-history-access";
import { reportCivilDateTime, reportDuration } from "@/lib/reports/operator-report";
import { useReportExecution } from "@/lib/reports/use-report-execution";

const entry = REPORT_CATALOG.find((report) => report.id === "operator-pauses")!;
const viewLabels = { completed: "Realizadas", open: "Em andamento" };
const statusLabels = {
  completed: "Encerrada",
  open: "Em andamento",
  invalid: "Horários inconsistentes",
};

function filterKey(filters: PauseFilters) {
  return JSON.stringify([
    filters.period.startDate,
    filters.period.endDate,
    filters.operators.map(({ id }) => id).sort((a, b) => a - b),
    filters.reason?.id,
    filters.view,
    filters.source,
  ]);
}

function PauseResults({
  result,
  filters,
  exportDisabled,
}: {
  result: PauseResult;
  filters: PauseFilters;
  exportDisabled: boolean;
}) {
  const coverage = result.coverage && (
    <OperatorHistoryCoverageNotice coverage={result.coverage} />
  );
  if (!result.rows.length) {
    return (
      <>
        {coverage}
        {(!result.coverage || result.coverage.status === "available") && (
          <Alert severity="info">Nenhuma pausa encontrada para os filtros aplicados.</Alert>
        )}
      </>
    );
  }

  const open = filters.view === "open";
  const delphi = filters.source === "delphi";
  const durationLabel = delphi ? "Duração" : "Duração no período";
  const exceededLabel = delphi ? "Excesso" : "Excesso no período";
  const columns = [
    { label: "Operador" },
    { label: "Motivo" },
    { label: "Início", sortable: false },
    { label: "Fim", sortable: false },
    { label: "Limite", sortable: false },
    { label: open ? "Decorrido no período (provisório)" : durationLabel, sortable: false },
    { label: open ? "Excesso no período (provisório)" : exceededLabel, sortable: false },
    { label: "Situação" },
  ];
  const rows = result.rows.map((row) => {
    const cells = [
      `${row.operator} · #${row.operatorId}`,
      row.reason,
      reportCivilDateTime(row.startedAt),
      reportCivilDateTime(row.endedAt),
      row.limitSeconds === 0 ? "Sem limite" : reportDuration(row.limitSeconds),
      reportDuration(row.durationSeconds),
      reportDuration(row.exceededSeconds),
      statusLabels[row.status],
    ];
    return { key: row.id, cells, recordReferences: { 0: { kind: "user" as const, id: row.operatorId } }, search: [...cells, row.reasonId].join(" ") };
  });
  return (
    <>
      {coverage}
      {result.rows.some((row) => row.status === "invalid") && (
        <Alert severity="warning">Pausas com horários inconsistentes ficam fora dos totais.</Alert>
      )}
      {result.byOperator.length > 0 && (
        <ReportResultTable
          title="Totais por operador"
          columns={[
            { label: "Operador" },
            { label: "Pausas", numeric: true },
            { label: delphi ? "Duração total" : "Tempo no período", sortable: false },
            { label: exceededLabel, sortable: false },
          ]}
          rows={result.byOperator.map((item) => ({
            key: item.operatorId,
            recordReferences: { 0: { kind: "user", id: item.operatorId } },
            cells: [
              `${item.operator} · #${item.operatorId}`,
              item.count,
              reportDuration(item.seconds),
              reportDuration(item.exceededSeconds),
            ],
            search: `${item.operator} ${item.operatorId}`,
          }))}
          searchHint="Nome ou código do operador"
          exportDisabled
        />
      )}
      <ReportResultTable
        title="Intervalos de pausa"
        columns={columns}
        rows={rows}
        searchHint="Operador, motivo ou situação"
        exportDisabled={exportDisabled}
        onExport={() =>
          downloadReportCsv(
            `pausas-${delphi ? "delphi" : open ? "em-andamento" : "realizadas"}_${filters.period.startDate}_${filters.period.endDate}.csv`,
            [
              ...columns.slice(0, 4).map(({ label }) => label),
              "Limite (segundos, 0 = sem limite)",
              `${columns[5].label} (segundos)`,
              `${columns[6].label} (segundos)`,
              "Situação",
              ...(delphi ? ["Origem"] : []),
            ],
            result.rows.map((row, index) => [
              ...rows[index].cells.slice(0, 4).map((cell) => (cell === "—" ? "" : cell)),
              row.limitSeconds,
              row.durationSeconds,
              row.exceededSeconds,
              statusLabels[row.status],
              ...(delphi ? ["Delphi"] : []),
            ]),
          )
        }
      />
    </>
  );
}

export function OperatorPausesReport({
  instance,
  token,
  scope,
}: {
  instance: string;
  token: string;
  scope: string;
}) {
  const [draft, setDraft] = useState(() => defaultPauseFilters("completed"));
  const [includeInactive, setIncludeInactive] = useState(false);
  const delphiHistoryEnabled = useDelphiOperatorHistoryEnabled();
  const api = useMemo(() => operatorPausesApi(instance, token), [instance, token]);
  const operators = useMemo(
    () => api.options("operator", includeInactive, draft.source),
    [api, includeInactive, draft.source],
  );
  const reasons = useMemo(() => api.options("reason", false, draft.source), [api, draft.source]);
  const { applied, result, loading, error, generatedAt, generate } = useReportExecution({
    scope,
    execute: api.execute,
    validate: validatePauseFilters,
  });
  const resultMatchesTab = applied?.view === draft.view && applied.source === draft.source;
  const dirty = Boolean(applied && filterKey(applied) !== filterKey(draft));

  function selectTab(view: PauseView) {
    const next = { ...draft, view };
    setDraft(next);
    if (applied) void generate(next);
  }

  function selectSource(source: PauseSource | null) {
    if (!source || source === draft.source) return;
    const next: PauseFilters = { ...draft, source, view: "completed", reason: null };
    setDraft(next);
    if (applied) void generate(next);
  }

  return (
    <ReportPageShell
      instance={instance}
      category="Atendimento e WhatsApp"
      title={entry.title}
      description={entry.description}
    >
      {delphiHistoryEnabled && (
        <div>
          <ToggleButtonGroup
            size="small"
            value={draft.source}
            exclusive
            onChange={(_, source: PauseSource | null) => selectSource(source)}
            aria-label="Origem das pausas"
            disabled={loading}
          >
            <ToggleButton value="web">Web</ToggleButton>
            <ToggleButton value="delphi">Delphi</ToggleButton>
          </ToggleButtonGroup>
        </div>
      )}
      {draft.source === "web" ? (
        <Tabs
          value={draft.view}
          onChange={(_, view: PauseView) => selectTab(view)}
          aria-label="Situação das pausas"
        >
          <Tab label={viewLabels.completed} value="completed" disabled={loading} />
          <Tab label={viewLabels.open} value="open" disabled={loading} />
        </Tabs>
      ) : (
        <Alert severity="info">
          O recorte usa a data de início da pausa e inclui a duração completa de cada pausa encerrada no Delphi.
        </Alert>
      )}
      <ReportFilterPanel
        period={draft.period}
        onPeriodChange={(period) => setDraft((current) => ({ ...current, period }))}
        onGenerate={() => void generate(draft)}
        onClear={() => {
          setDraft(defaultPauseFilters(draft.view, draft.source));
          setIncludeInactive(false);
        }}
        onRestore={applied && resultMatchesTab ? () => setDraft(applied) : undefined}
        dirty={dirty && resultMatchesTab}
        loading={loading}
      >
        <SearchableEntityFilter
          multiple
          label="Operadores"
          scope={`${scope}:${draft.source}:${includeInactive}`}
          loadOptions={operators}
          value={draft.operators}
          onChange={(operators) => setDraft((current) => ({ ...current, operators }))}
          scopeHint="Sem seleção, inclui todos os operadores com pausas no período."
        />
        <SearchableEntityFilter
          label="Motivo"
          scope={`${scope}:${draft.source}`}
          loadOptions={reasons}
          value={draft.reason}
          onChange={(reason) => setDraft((current) => ({ ...current, reason }))}
          emptyLabel="Nenhum motivo encontrado"
          moreLabel="Carregar mais motivos"
          scopeHint="Sem seleção, inclui todos os motivos."
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={includeInactive}
              onChange={(_, checked) => setIncludeInactive(checked)}
            />
          }
          label="Incluir inativos na seleção"
        />
      </ReportFilterPanel>
      <ReportExecutionStatus
        loading={loading}
        error={error}
        generatedAt={resultMatchesTab ? generatedAt : null}
        hasResult={result !== null && resultMatchesTab}
        labels={
          applied && resultMatchesTab
            ? [
                reportPeriodLabel(applied.period),
                applied.operators.length
                  ? `${applied.operators.length} operador(es) selecionado(s)`
                  : "Todos os operadores",
                applied.reason?.label ?? "Todos os motivos",
                ...(delphiHistoryEnabled ? [applied.source === "delphi" ? "Origem Delphi" : "Origem Web"] : []),
                "Horários no fuso do CRM",
              ]
            : []
        }
      />
      {result && applied && resultMatchesTab && (
        <PauseResults
          key={generatedAt}
          filters={applied}
          result={result}
          exportDisabled={dirty || loading || Boolean(error)}
        />
      )}
    </ReportPageShell>
  );
}
