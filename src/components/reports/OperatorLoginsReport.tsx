"use client";

import { useMemo, useState } from "react";
import { Alert, Checkbox, FormControlLabel } from "@mui/material";
import { OperatorHistoryCoverageNotice } from "./OperatorHistoryCoverageNotice";
import { ReportResultTable } from "./ReportResults";
import { ReportExecutionStatus, ReportFilterPanel, ReportPageShell } from "./ReportWorkflow";
import { SearchableEntityFilter } from "./SearchableEntityFilter";
import { REPORT_CATALOG } from "@/lib/reports/catalog";
import { downloadReportCsv, reportPeriodLabel } from "@/lib/reports/filters";
import { operatorLoginsApi, type OperatorLoginResult } from "@/lib/reports/operator-logins";
import {
  defaultOperatorFilters,
  reportCivilDateTime,
  reportDuration,
  validateOperatorFilters,
  type OperatorFilters,
} from "@/lib/reports/operator-report";
import { useReportExecution } from "@/lib/reports/use-report-execution";

const entry = REPORT_CATALOG.find((report) => report.id === "operator-logins")!;
const statusLabels = {
  completed: "Encerrada",
  open: "Saída não registrada",
  invalid: "Horários inconsistentes",
};
const columns = [
  { label: "Operador" },
  { label: "Módulo" },
  { label: "Entrada" },
  { label: "Saída" },
  { label: "Duração" },
  { label: "Situação" },
];

function filterKey({ period, operators }: OperatorFilters) {
  return JSON.stringify([
    period.startDate,
    period.endDate,
    operators.map(({ id }) => id).sort((a, b) => a - b),
  ]);
}

function LoginResults({
  result,
  period,
  exportDisabled,
}: {
  result: OperatorLoginResult;
  period: OperatorFilters["period"];
  exportDisabled: boolean;
}) {
  const rows = result.rows.map((row) => {
    const cells = [
      `${row.operator} · #${row.operatorId}`,
      row.module ?? "—",
      reportCivilDateTime(row.startedAt),
      reportCivilDateTime(row.endedAt),
      reportDuration(row.durationSeconds),
      statusLabels[row.status],
    ];
    return {
      key: row.id,
      cells,
      recordReferences: { 0: { kind: "user" as const, id: row.operatorId } },
      sortValues: [cells[0], row.module, row.startedAt, row.endedAt, row.durationSeconds, cells[5]],
      search: cells.join(" "),
    };
  });

  return (
    <>
      <OperatorHistoryCoverageNotice coverage={result.coverage} />
      {result.coverage.status === "available" && rows.length === 0 && (
        <Alert severity="info">Nenhuma sessão encontrada para os filtros aplicados.</Alert>
      )}
      {rows.length > 0 && (
        <ReportResultTable
          title="Sessões do Delphi"
          columns={columns}
          rows={rows}
          searchHint="Operador, módulo ou situação"
          exportDisabled={exportDisabled}
          onExport={() =>
            downloadReportCsv(
              `login-delphi_${period.startDate}_${period.endDate}.csv`,
              ["Operador", "Módulo", "Entrada", "Saída", "Duração (segundos)", "Situação", "Origem"],
              result.rows.map((row, index) => [
                rows[index].cells[0],
                row.module,
                rows[index].cells[2],
                row.endedAt ? rows[index].cells[3] : "",
                row.durationSeconds,
                statusLabels[row.status],
                "Delphi",
              ]),
            )
          }
        />
      )}
    </>
  );
}

export function OperatorLoginsReport({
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
  const api = useMemo(() => operatorLoginsApi(instance, token), [instance, token]);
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
          scopeHint="Sem seleção, inclui todos os operadores com entradas no período."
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
                "Recorte pela data de entrada",
                "Horários no fuso do CRM",
              ]
            : []
        }
      />
      {result && applied && (
        <LoginResults
          key={generatedAt}
          result={result}
          period={applied.period}
          exportDisabled={dirty || loading || Boolean(error)}
        />
      )}
    </ReportPageShell>
  );
}
