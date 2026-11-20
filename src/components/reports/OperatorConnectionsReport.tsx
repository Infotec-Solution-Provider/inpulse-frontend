"use client";

import { useMemo, useState } from "react";
import { Alert, Checkbox, FormControlLabel } from "@mui/material";
import { ReportResultTable } from "./ReportResults";
import { ReportExecutionStatus, ReportFilterPanel, ReportPageShell } from "./ReportWorkflow";
import { SearchableEntityFilter } from "./SearchableEntityFilter";
import { REPORT_CATALOG } from "@/lib/reports/catalog";
import { downloadReportCsv, reportPeriodLabel } from "@/lib/reports/filters";
import { operatorConnectionsApi, type ConnectionResult } from "@/lib/reports/operator-connections";
import {
  defaultOperatorFilters,
  reportCivilDateTime,
  reportDuration,
  validateOperatorFilters,
  type OperatorFilters,
} from "@/lib/reports/operator-report";
import { useReportExecution } from "@/lib/reports/use-report-execution";

const entry = REPORT_CATALOG.find((report) => report.id === "operator-connections")!;
const statusLabels = {
  observing: "Em observação",
  silent: "Sem heartbeat há mais de 90 s",
  disconnected: "Desconexão registrada",
  gap: "Lacuna na sessão",
  closed: "Encerrada sem motivo identificado",
  invalid: "Horários inconsistentes",
};

function connectionStatusLabel(row: ConnectionResult["rows"][number]) {
  return row.status === "gap" && !row.resumedAt
    ? "Lacuna sem retomada registrada"
    : statusLabels[row.status];
}

function filterKey(filters: OperatorFilters) {
  return JSON.stringify([
    filters.period.startDate,
    filters.period.endDate,
    filters.operators.map(({ id }) => id).sort((a, b) => a - b),
  ]);
}

function ConnectionResults({
  result,
  filters,
  exportDisabled,
}: {
  result: ConnectionResult;
  filters: OperatorFilters;
  exportDisabled: boolean;
}) {
  if (!result.rows.length)
    return <Alert severity="info">Nenhum segmento encontrado para os filtros aplicados.</Alert>;

  const fileSuffix = `${filters.period.startDate}_${filters.period.endDate}.csv`;
  const totalsColumns = [
    { label: "Operador" },
    { label: "Tempo conectado no período", sortable: false },
  ];
  const detailColumns = [
    { label: "Operador" },
    { label: "Início observado", sortable: false },
    { label: "Última observação", sortable: false },
    { label: "Fim registrado", sortable: false },
    { label: "Situação" },
    { label: "Tempo no período", sortable: false },
    { label: "Retomada após lacuna", sortable: false },
    { label: "Lacuna da sessão no período", sortable: false },
  ];
  const details = result.rows.map((row) => {
    const cells = [
      `${row.operator} · #${row.operatorId}`,
      reportCivilDateTime(row.startedAt),
      reportCivilDateTime(row.lastSeenAt),
      reportCivilDateTime(row.endedAt),
      connectionStatusLabel(row),
      reportDuration(row.observedSeconds),
      reportCivilDateTime(row.resumedAt),
      reportDuration(row.gapSeconds),
    ];
    return { key: row.id, cells, search: cells.join(" ") };
  });
  return (
    <>
      {result.rows.some((row) => row.status === "invalid") && (
        <Alert severity="warning">
          Segmentos com horários inconsistentes ficam fora dos totais.
        </Alert>
      )}
      {result.byOperator.length > 0 && (
        <ReportResultTable
          title="Totais por operador"
          columns={totalsColumns}
          rows={result.byOperator.map((item) => ({
            key: item.operatorId,
            cells: [`${item.operator} · #${item.operatorId}`, reportDuration(item.observedSeconds)],
            search: `${item.operator} ${item.operatorId}`,
          }))}
          searchHint="Nome ou código do operador"
          exportDisabled={exportDisabled}
          onExport={() =>
            downloadReportCsv(
              `conexao-telefonica-totais_${fileSuffix}`,
              ["Código do operador", "Operador", "Tempo conectado (segundos)"],
              result.byOperator.map((item) => [
                item.operatorId,
                item.operator,
                item.observedSeconds,
              ]),
            )
          }
        />
      )}
      <ReportResultTable
        title="Segmentos de conexão"
        columns={detailColumns}
        rows={details}
        searchHint="Operador, horário ou situação"
        exportDisabled={exportDisabled}
        onExport={() =>
          downloadReportCsv(
            `conexao-telefonica-segmentos_${fileSuffix}`,
            [
              "Código do operador",
              "Operador",
              "Início observado",
              "Última observação",
              "Fim registrado",
              "Situação",
              "Tempo no período (segundos)",
              "Retomada após lacuna",
              "Lacuna da sessão no período (segundos)",
            ],
            result.rows.map((row) => [
              row.operatorId,
              row.operator,
              row.startedAt,
              row.lastSeenAt,
              row.endedAt,
              connectionStatusLabel(row),
              row.observedSeconds,
              row.resumedAt,
              row.gapSeconds,
            ]),
          )
        }
      />
    </>
  );
}

export function OperatorConnectionsReport({
  instance,
  token,
  scope,
}: {
  instance: string;
  token: string;
  scope: string;
}) {
  const [draft, setDraft] = useState(defaultOperatorFilters);
  const [includeInactive, setIncludeInactive] = useState(false);
  const api = useMemo(() => operatorConnectionsApi(instance, token), [instance, token]);
  const operators = useMemo(() => api.options(includeInactive), [api, includeInactive]);
  const { applied, result, loading, error, generatedAt, generate } = useReportExecution({
    scope,
    execute: api.execute,
    validate: validateOperatorFilters,
  });
  const dirty = Boolean(applied && filterKey(applied) !== filterKey(draft));

  return (
    <ReportPageShell
      instance={instance}
      category="Atendimento e WhatsApp"
      title={entry.title}
      description={entry.description}
    >
      <ReportFilterPanel
        period={draft.period}
        onPeriodChange={(period) => setDraft((current) => ({ ...current, period }))}
        onGenerate={() => void generate(draft)}
        onClear={() => {
          setDraft(defaultOperatorFilters());
          setIncludeInactive(false);
        }}
        onRestore={applied ? () => setDraft(applied) : undefined}
        dirty={dirty}
        loading={loading}
      >
        <SearchableEntityFilter
          multiple
          label="Operadores"
          scope={`${scope}:${includeInactive}`}
          loadOptions={operators}
          value={draft.operators}
          onChange={(operators) => setDraft((current) => ({ ...current, operators }))}
          scopeHint="Sem seleção, inclui todos os operadores com observações no período."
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
        generatedAt={generatedAt}
        hasResult={result !== null}
        labels={
          applied
            ? [
                reportPeriodLabel(applied.period),
                applied.operators.length
                  ? `${applied.operators.length} operador(es) selecionado(s)`
                  : "Todos os operadores",
                "Horários no fuso do CRM",
              ]
            : []
        }
      />
      {result && applied && (
        <>
          {result.rows.length > 0 && (
            <p className="ip-report-muted text-sm">
              Os totais contam as conexões simultâneas uma vez por operador. O tempo observado
              termina no último sinal recebido.
            </p>
          )}
          <ConnectionResults
            key={generatedAt}
            result={result}
            filters={applied}
            exportDisabled={dirty || loading || Boolean(error)}
          />
        </>
      )}
    </ReportPageShell>
  );
}
