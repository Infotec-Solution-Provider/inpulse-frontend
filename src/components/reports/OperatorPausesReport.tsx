"use client";

import { useMemo, useState } from "react";
import { Alert, Checkbox, FormControlLabel, Tab, Tabs } from "@mui/material";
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
  type PauseView,
} from "@/lib/reports/operator-pauses";
import { useReportExecution } from "@/lib/reports/use-report-execution";

const entry = REPORT_CATALOG.find((report) => report.id === "operator-pauses")!;
const viewLabels = { completed: "Realizadas", open: "Em andamento" };
const statusLabels = {
  completed: "Encerrada",
  open: "Em andamento",
  invalid: "Horários inconsistentes",
};

function duration(seconds: number | null) {
  if (seconds === null) return "—";
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function civilDateTime(value: string | null) {
  if (value === null) return "—";
  const [date, time] = value.split(" ");
  return `${date.split("-").reverse().join("/")} ${time}`;
}

function filterKey(filters: PauseFilters) {
  return JSON.stringify([
    filters.period.startDate,
    filters.period.endDate,
    filters.operators.map(({ id }) => id).sort((a, b) => a - b),
    filters.reason?.id,
    filters.view,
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
  if (!result.rows.length)
    return <Alert severity="info">Nenhuma pausa encontrada para os filtros aplicados.</Alert>;

  const open = filters.view === "open";
  const columns = [
    { label: "Operador" },
    { label: "Motivo" },
    { label: "Início", sortable: false },
    { label: "Fim", sortable: false },
    { label: "Limite", sortable: false },
    { label: open ? "Decorrido no período (provisório)" : "Duração no período", sortable: false },
    { label: open ? "Excesso no período (provisório)" : "Excesso no período", sortable: false },
    { label: "Situação" },
  ];
  const rows = result.rows.map((row) => {
    const cells = [
      `${row.operator} · #${row.operatorId}`,
      row.reason,
      civilDateTime(row.startedAt),
      civilDateTime(row.endedAt),
      row.limitSeconds === 0 ? "Sem limite" : duration(row.limitSeconds),
      duration(row.durationSeconds),
      duration(row.exceededSeconds),
      statusLabels[row.status],
    ];
    return { key: row.id, cells, search: [...cells, row.reasonId].join(" ") };
  });
  return (
    <>
      {result.rows.some((row) => row.status === "invalid") && (
        <Alert severity="warning">Pausas com horários inconsistentes ficam fora dos totais.</Alert>
      )}
      {result.byOperator.length > 0 && (
        <ReportResultTable
          title="Totais por operador"
          columns={[
            { label: "Operador" },
            { label: "Pausas", numeric: true },
            { label: "Tempo no período", sortable: false },
            { label: "Excesso no período", sortable: false },
          ]}
          rows={result.byOperator.map((item) => ({
            key: item.operatorId,
            cells: [
              `${item.operator} · #${item.operatorId}`,
              item.count,
              duration(item.seconds),
              duration(item.exceededSeconds),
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
            `pausas-${open ? "em-andamento" : "realizadas"}_${filters.period.startDate}_${filters.period.endDate}.csv`,
            [
              ...columns.slice(0, 4).map(({ label }) => label),
              "Limite (segundos, 0 = sem limite)",
              `${columns[5].label} (segundos)`,
              `${columns[6].label} (segundos)`,
              "Situação",
            ],
            result.rows.map((row, index) => [
              ...rows[index].cells.slice(0, 4).map((cell) => (cell === "—" ? "" : cell)),
              row.limitSeconds,
              row.durationSeconds,
              row.exceededSeconds,
              statusLabels[row.status],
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
  const api = useMemo(() => operatorPausesApi(instance, token), [instance, token]);
  const operators = useMemo(() => api.options("operator", includeInactive), [api, includeInactive]);
  const reasons = useMemo(() => api.options("reason"), [api]);
  const { applied, result, loading, error, generatedAt, generate } = useReportExecution({
    scope,
    execute: api.execute,
    validate: validatePauseFilters,
  });
  const resultMatchesTab = applied?.view === draft.view;
  const dirty = Boolean(applied && filterKey(applied) !== filterKey(draft));

  function selectTab(view: PauseView) {
    const next = { ...draft, view };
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
      <Tabs
        value={draft.view}
        onChange={(_, view: PauseView) => selectTab(view)}
        aria-label="Situação das pausas"
      >
        <Tab label={viewLabels.completed} value="completed" disabled={loading} />
        <Tab label={viewLabels.open} value="open" disabled={loading} />
      </Tabs>
      <ReportFilterPanel
        period={draft.period}
        onPeriodChange={(period) => setDraft((current) => ({ ...current, period }))}
        onGenerate={() => void generate(draft)}
        onClear={() => {
          setDraft(defaultPauseFilters(draft.view));
          setIncludeInactive(false);
        }}
        onRestore={applied && resultMatchesTab ? () => setDraft(applied) : undefined}
        dirty={dirty && resultMatchesTab}
        loading={loading}
      >
        <SearchableEntityFilter
          multiple
          label="Operadores"
          scope={`${scope}:${includeInactive}`}
          loadOptions={operators}
          value={draft.operators}
          onChange={(operators) => setDraft((current) => ({ ...current, operators }))}
          scopeHint="Sem seleção, inclui todos os operadores com pausas no período."
        />
        <SearchableEntityFilter
          label="Motivo"
          scope={scope}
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
