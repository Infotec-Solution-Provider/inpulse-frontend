"use client";

import { useMemo, useState } from "react";
import { Checkbox, FormControlLabel } from "@mui/material";
import { OperatorConnectionResults } from "./OperatorConnectionResults";
import { ReportExecutionStatus, ReportFilterPanel, ReportPageShell } from "./ReportWorkflow";
import { SearchableEntityFilter } from "./SearchableEntityFilter";
import { REPORT_CATALOG } from "@/lib/reports/catalog";
import { reportPeriodLabel } from "@/lib/reports/filters";
import { operatorConnectionsApi } from "@/lib/reports/operator-connections";
import {
  defaultOperatorFilters,
  reportCivilDateTime,
  validateOperatorFilters,
  type OperatorFilters,
} from "@/lib/reports/operator-report";
import { useReportExecution } from "@/lib/reports/use-report-execution";

const entry = REPORT_CATALOG.find((report) => report.id === "operator-connections")!;
function filterKey(filters: OperatorFilters) {
  return JSON.stringify([
    filters.period.startDate,
    filters.period.endDate,
    filters.operators.map(({ id }) => id).sort((a, b) => a - b),
  ]);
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
                ...(result?.checkedAt
                  ? [`Consulta no relógio do CRM · ${reportCivilDateTime(result.checkedAt)}`]
                  : ["Horários no fuso do CRM"]),
              ]
            : []
        }
      />
      {result && applied && (
        <OperatorConnectionResults
          key={generatedAt}
          result={result}
          filters={applied}
          instance={instance}
          exportDisabled={dirty || loading || Boolean(error)}
        />
      )}
    </ReportPageShell>
  );
}
