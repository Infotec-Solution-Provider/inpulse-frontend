"use client";
import RecordLink from "@/lib/components/record-link";

import { useState } from "react";
import { Alert, Button, Chip, MenuItem, Tab, Tabs, TextField } from "@mui/material";
import { Printer } from "lucide-react";
import { ReportResultChart, ReportResultTable, type ResultColumn } from "./ReportResults";
import { downloadReportCsv, reportPeriodLabel } from "@/lib/reports/filters";
import type {
  ConnectionResult,
  ConnectionTimelinePeriod,
} from "@/lib/reports/operator-connections";
import {
  reportCivilDateTime,
  reportDuration,
  type OperatorFilters,
} from "@/lib/reports/operator-report";
import { printOperatorConnections } from "@/lib/reports/print-operator-connections";

type Segment = ConnectionResult["rows"][number];
type View = "overview" | "segments" | "gaps";

const statusLabels = {
  observing: "Em observação",
  silent: "Sem heartbeat há mais de 90 s",
  disconnected: "Desconexão registrada",
  gap: "Lacuna na sessão",
  closed: "Encerrada sem motivo identificado",
  invalid: "Horários inconsistentes",
};
const segmentFilters = [["all", "Todas as situações"], ...Object.entries(statusLabels)];
const gapFilters = [
  ["all", "Todas as lacunas"],
  ["known", "Com retomada registrada"],
  ["unresolved", "Sem duração determinada"],
];
const granularityLabels = { day: "dia", month: "mês", year: "ano", period: "período completo" };

function statusLabel(row: Segment) {
  return row.status === "gap" && row.resumedAt === null
    ? "Lacuna sem retomada registrada"
    : statusLabels[row.status];
}

function isGap(row: Segment) {
  return row.status === "silent" || (row.status === "gap" && row.gapSeconds !== 0);
}

function dateLabel(date: string) {
  return date.split("-").reverse().join("/");
}

function timelineLabel(period: ConnectionTimelinePeriod) {
  return period.startDate === period.endDate
    ? dateLabel(period.startDate)
    : reportPeriodLabel(period);
}

function chartLabel(date: string, granularity: keyof typeof granularityLabels) {
  if (granularity === "day") return date.slice(5).split("-").reverse().join("/");
  if (granularity === "month") return `${date.slice(5, 7)}/${date.slice(0, 4)}`;
  if (granularity === "year") return date.slice(0, 4);
  return "Período";
}

const timelineColumns: ResultColumn[] = [
  { label: "Período" },
  { label: "Tempo observado" },
  { label: "Operadores com tempo", numeric: true },
];

function OperatorConnectionOverview({
  result,
  fileSuffix,
  exportDisabled,
  onDrillDown,
  onPrint,
}: {
  result: ConnectionResult;
  fileSuffix: string;
  exportDisabled: boolean;
  onDrillDown: (operatorId: number) => void;
  onPrint: (tables: Parameters<typeof printOperatorConnections>[1]) => void;
}) {
  const analysis = result.analysis;
  const operators = analysis?.operators ?? result.byOperator;
  const totals = analysis?.totals;
  const timeline = analysis?.timeline;
  const periods = timeline?.periods ?? [];
  const kpis = totals
    ? [
        { label: "Tempo observado da equipe", value: reportDuration(totals.observedSeconds) },
        { label: "Operadores com observação", value: totals.operatorsObserved },
        { label: "Lacunas com retomada", value: totals.knownGaps },
        { label: "Ocorrências sem duração", value: totals.gapsWithoutReturn + totals.silent },
      ]
    : [];
  const columns: ResultColumn[] = [
    { label: "Operador", sortable: true },
    { label: "Tempo conectado no período" },
    ...(analysis
      ? [
          { label: "Segmentos", numeric: true },
          { label: "Lacunas com retomada", numeric: true },
          { label: "Lacunas sem retomada", numeric: true },
          { label: "Sem heartbeat", numeric: true },
          { label: "Inconsistências", numeric: true },
        ]
      : []),
  ];
  const operatorRows = operators.map((operator) => {
    const counts =
      "segments" in operator
        ? [
            operator.segments,
            operator.knownGaps,
            operator.gapsWithoutReturn,
            operator.silent,
            operator.invalid,
          ]
        : [];
    const label = `${operator.operator} · #${operator.operatorId}`;
    return {
      key: operator.operatorId,
      cells: [
        <span key={operator.operatorId} className="flex flex-wrap items-center gap-2">
          <RecordLink reference={{ kind: "user", id: operator.operatorId }}>{label}</RecordLink>
          <Button
          size="small"
          onClick={() => onDrillDown(operator.operatorId)}
          aria-label={`Ver segmentos de ${label}`}
        >
            Ver segmentos
          </Button>
        </span>,
        reportDuration(operator.observedSeconds),
        ...counts,
      ],
      sortValues: [label, operator.observedSeconds, ...counts],
      search: label,
      printCells: [label, reportDuration(operator.observedSeconds), ...counts],
      csvCells: [operator.operatorId, operator.operator, operator.observedSeconds, ...counts],
    };
  });
  const periodRows = periods.map((period) => ({
    key: period.startDate,
    cells: [
      timelineLabel(period),
      reportDuration(period.observedSeconds),
      period.operatorsWithTime,
    ],
    sortValues: [period.startDate, period.observedSeconds, period.operatorsWithTime],
    search: timelineLabel(period),
  }));
  const exportTimeline = () =>
    downloadReportCsv(
      `conexao-telefonica-evolucao_${fileSuffix}`,
      ["Data inicial", "Data final", "Tempo observado (segundos)", "Operadores com tempo"],
      periods.map((period) => [
        period.startDate,
        period.endDate,
        period.observedSeconds,
        period.operatorsWithTime,
      ]),
    );
  return (
    <>
      {totals && (
        <section className="ip-report-panel grid gap-3" aria-label="Resumo da conexão">
          <dl className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {kpis.map(({ label, value }) => (
              <div key={label}>
                <dt className="ip-report-muted text-sm">{label}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">
                  {value.toLocaleString("pt-BR")}
                </dd>
              </div>
            ))}
          </dl>
          <p className="ip-report-muted text-sm">
            {totals.segments.toLocaleString("pt-BR")} segmentos no recorte.
            {totals.overlapSeconds > 0 &&
              ` A união por operador eliminou ${reportDuration(totals.overlapSeconds)} de sobreposição.`}
          </p>
        </section>
      )}
      <div className="flex justify-end">
        <Button
          variant="outlined"
          startIcon={<Printer size={16} />}
          disabled={exportDisabled}
          onClick={() =>
            onPrint([
              ...(kpis.length
                ? [
                    {
                      title: "Resumo",
                      headers: ["Indicador", "Resultado"],
                      rows: kpis.map(({ label, value }) => [label, value]),
                    },
                  ]
                : []),
              {
                title: "Totais por operador",
                headers: columns.map(({ label }) => label),
                rows: operatorRows.map((row) => row.printCells),
              },
              ...(periodRows.length
                ? [
                    {
                      title: "Evolução do tempo observado",
                      headers: timelineColumns.map(({ label }) => label),
                      rows: periodRows.map((row) => row.cells),
                    },
                  ]
                : []),
            ])
          }
        >
          Imprimir resumo / salvar PDF
        </Button>
      </div>
      {timeline?.periods === null && (
        <Alert severity="info">
          A evolução por período está indisponível. Os totais e segmentos continuam disponíveis.
        </Alert>
      )}
      {timeline && periods.length > 0 && (
        <>
          <ReportResultChart
            title="Evolução do tempo observado"
            metric="Tempo observado"
            initialType={periods.length > 1 ? "line" : "bar"}
            formatValue={reportDuration}
            hideXAxis={periods.length > 18}
            note={`Agrupado por ${granularityLabels[timeline.granularity]} no fuso do CRM. A tabela abaixo traz os valores por período.`}
            points={periods.map(({ startDate, observedSeconds }) => ({
              label: chartLabel(startDate, timeline.granularity),
              total: observedSeconds,
            }))}
          />
          <ReportResultTable
            title="Evolução por período"
            columns={timelineColumns}
            rows={periodRows}
            searchHint="Data de início ou fim"
            exportDisabled={exportDisabled}
            onExport={exportTimeline}
          />
        </>
      )}
      {operatorRows.length > 0 && (
        <ReportResultTable
          title="Totais por operador"
          columns={columns}
          rows={operatorRows}
          searchHint="Nome ou código do operador"
          exportDisabled={exportDisabled}
          onExport={() =>
            downloadReportCsv(
              `conexao-telefonica-totais_${fileSuffix}`,
              [
                "Código do operador",
                "Operador",
                "Tempo conectado (segundos)",
                ...columns.slice(2).map(({ label }) => label),
              ],
              operatorRows.map((row) => row.csvCells),
            )
          }
        />
      )}
    </>
  );
}

const segmentColumns: ResultColumn[] = [
  { label: "Operador" },
  { label: "Início observado" },
  { label: "Última observação" },
  { label: "Fim registrado" },
  { label: "Situação" },
  { label: "Tempo no período" },
  { label: "Retomada após lacuna" },
  { label: "Lacuna da sessão no período" },
];
const gapFields = [0, 2, 6, 4, 7];
const gapColumns = gapFields.map((index) => segmentColumns[index]);
const segmentCsvHeaders = [
  "Operador",
  "Início observado",
  "Última observação",
  "Fim registrado",
  "Situação",
  "Tempo no período (segundos)",
  "Retomada após lacuna",
  "Lacuna da sessão no período (segundos)",
];

function OperatorConnectionDetails({
  result,
  gaps,
  operatorFocus,
  onClearOperator,
  fileSuffix,
  exportDisabled,
  onPrint,
}: {
  result: ConnectionResult;
  gaps: boolean;
  operatorFocus: number | null;
  onClearOperator: () => void;
  fileSuffix: string;
  exportDisabled: boolean;
  onPrint: (
    tables: Parameters<typeof printOperatorConnections>[1],
    detailContext: string[],
  ) => void;
}) {
  const [filter, setFilter] = useState("all");
  const options = gaps ? gapFilters : segmentFilters;
  const filterLabel = options.find(([value]) => value === filter)?.[1] ?? "";
  const title = gaps ? "Lacunas e falta de sinal" : "Segmentos de conexão";
  const columns = gaps ? gapColumns : segmentColumns;
  const focusedOperator = result.rows.find((row) => row.operatorId === operatorFocus)?.operator;
  const rows = result.rows
    .filter((row) => {
      if (operatorFocus !== null && row.operatorId !== operatorFocus) return false;
      if (!gaps) return filter === "all" || filter === row.status;
      if (!isGap(row)) return false;
      if (filter === "known") return row.gapSeconds !== null && row.gapSeconds > 0;
      return filter !== "unresolved" || row.gapSeconds === null;
    })
    .map((row) => {
      const label = `${row.operator} · #${row.operatorId}`;
      const status = statusLabel(row);
      const cells = [
        label,
        reportCivilDateTime(row.startedAt),
        reportCivilDateTime(row.lastSeenAt),
        reportCivilDateTime(row.endedAt),
        status,
        reportDuration(row.observedSeconds),
        reportCivilDateTime(row.resumedAt),
        reportDuration(row.gapSeconds),
      ];
      const values = [
        label,
        row.startedAt,
        row.lastSeenAt,
        row.endedAt,
        status,
        row.observedSeconds,
        row.resumedAt,
        row.gapSeconds,
      ];
      const csv = [
        row.operator,
        row.startedAt,
        row.lastSeenAt,
        row.endedAt,
        status,
        row.observedSeconds,
        row.resumedAt,
        row.gapSeconds,
      ];
      return {
        key: row.id,
        recordReferences: { 0: { kind: "user" as const, id: row.operatorId } },
        cells: gaps ? gapFields.map((index) => cells[index]) : cells,
        sortValues: gaps ? gapFields.map((index) => values[index]) : values,
        search: cells.join(" "),
        csvCells: [row.operatorId, ...(gaps ? gapFields.map((index) => csv[index]) : csv)],
      };
    });
  return (
    <>
      <div className="ip-report-panel flex flex-wrap items-center gap-3">
        <TextField
          size="small"
          select
          label={gaps ? "Tipo de lacuna" : "Situação do segmento"}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          sx={{ minWidth: 220, maxWidth: "100%" }}
        >
          {options.map(([value, label]) => (
            <MenuItem value={value} key={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        {focusedOperator && <Chip label={focusedOperator} onDelete={onClearOperator} />}
        <Button
          className="sm:ml-auto"
          variant="outlined"
          startIcon={<Printer size={16} />}
          disabled={exportDisabled || rows.length === 0}
          onClick={() =>
            onPrint(
              [
                {
                  title,
                  headers: columns.map(({ label }) => label),
                  rows: rows.map((row) => row.cells),
                },
              ],
              [filterLabel, ...(focusedOperator ? [`Operador · ${focusedOperator}`] : [])],
            )
          }
        >
          {gaps ? "Imprimir lacunas / salvar PDF" : "Imprimir segmentos / salvar PDF"}
        </Button>
      </div>
      {gaps && (
        <p className="ip-report-muted text-sm">
          A lacuna pertence à sessão. O mesmo operador pode ter outra conexão observada nesse
          horário.
        </p>
      )}
      {rows.length === 0 ? (
        <Alert severity="info">Nenhum registro para os filtros desta visualização.</Alert>
      ) : (
        <ReportResultTable
          title={title}
          columns={columns}
          rows={rows}
          searchHint="Operador, horário ou situação"
          exportDisabled={exportDisabled}
          exportDescription="O CSV inclui todos os registros dos filtros desta visualização."
          onExport={() =>
            downloadReportCsv(
              `conexao-telefonica-${gaps ? "lacunas" : "segmentos"}_${fileSuffix}`,
              [
                "Código do operador",
                ...(gaps ? gapFields.map((index) => segmentCsvHeaders[index]) : segmentCsvHeaders),
              ],
              rows.map((row) => row.csvCells),
            )
          }
        />
      )}
    </>
  );
}

export function OperatorConnectionResults({
  result,
  filters,
  instance,
  exportDisabled,
}: {
  result: ConnectionResult;
  filters: OperatorFilters;
  instance: string;
  exportDisabled: boolean;
}) {
  const [view, setView] = useState<View>("overview");
  const [operatorFocus, setOperatorFocus] = useState<number | null>(null);
  const [printError, setPrintError] = useState(false);
  if (!result.rows.length)
    return <Alert severity="info">Nenhum segmento encontrado para os filtros aplicados.</Alert>;

  const fileSuffix = `${filters.period.startDate}_${filters.period.endDate}.csv`;
  const print = (
    tables: Parameters<typeof printOperatorConnections>[1],
    details: string[] = [],
  ) => {
    const context = [
      `Empresa · ${instance}`,
      `Período · ${reportPeriodLabel(filters.period)}`,
      filters.operators.length
        ? `Operadores · ${filters.operators.map(({ label }) => label).join(", ")}`
        : "Todos os operadores",
      result.checkedAt
        ? `Consulta no relógio do CRM · ${reportCivilDateTime(result.checkedAt)}`
        : "Horários no fuso do CRM",
      ...details,
    ];
    setPrintError(!printOperatorConnections(context, tables));
  };
  const selectOperator = (operatorId: number) => {
    setOperatorFocus(operatorId);
    setView("segments");
  };
  return (
    <>
      <p className="ip-report-muted text-sm">
        O tempo observado termina no último sinal recebido. Os totais contam conexões simultâneas
        uma vez por operador.
      </p>
      {result.rows.some((row) => row.status === "invalid") && (
        <Alert severity="warning">
          Segmentos com horários inconsistentes ficam fora dos totais.
        </Alert>
      )}
      {printError && (
        <Alert severity="error">Não foi possível abrir a impressão do relatório.</Alert>
      )}
      <Tabs
        value={view}
        onChange={(_, next: View) => setView(next)}
        aria-label="Visualização da conexão"
        variant="scrollable"
      >
        <Tab
          label="Resumo"
          value="overview"
          id="connection-overview"
          aria-controls="connection-panel"
        />
        <Tab
          label="Segmentos"
          value="segments"
          id="connection-segments"
          aria-controls="connection-panel"
        />
        <Tab label="Lacunas" value="gaps" id="connection-gaps" aria-controls="connection-panel" />
      </Tabs>
      <div
        className="grid min-w-0 gap-4"
        role="tabpanel"
        id="connection-panel"
        aria-labelledby={`connection-${view}`}
      >
        {view === "overview" ? (
          <OperatorConnectionOverview
            result={result}
            fileSuffix={fileSuffix}
            exportDisabled={exportDisabled}
            onDrillDown={selectOperator}
            onPrint={print}
          />
        ) : (
          <OperatorConnectionDetails
            key={view}
            result={result}
            gaps={view === "gaps"}
            operatorFocus={operatorFocus}
            onClearOperator={() => setOperatorFocus(null)}
            fileSuffix={fileSuffix}
            exportDisabled={exportDisabled}
            onPrint={print}
          />
        )}
      </div>
    </>
  );
}
