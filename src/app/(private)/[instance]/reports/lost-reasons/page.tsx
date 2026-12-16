"use client";

import { AuthContext } from "@/app/auth-context";
import { ReportResultTable } from "@/components/reports/ReportResults";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";
import { ReportFormControls, ReportQueryStatus } from "@/components/reports/ReportFormControls";
import {
  downloadReportCsv,
  reportPeriodLabel,
  validateReportPeriod,
  type ReportPeriod,
} from "@/lib/reports/filters";
import { useReportForm } from "@/lib/reports/use-report-form";
import { getLostReasons } from "@/lib/services/marketing.service";
import { MenuItem, TextField } from "@mui/material";
import { useContext, useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartPanel,
  EmptyState,
  formatNumber,
  formatPercent,
  getCurrentMonthRange,
  MetricCard,
  formatShortDate,
  shortLabel,
} from "../_components/report-ui";

const COLORS = ["#ef4444", "#f97316", "#eab308", "#06b6d4", "#8b5cf6", "#64748b"];

export default function LostReasonsPage() {
  const { token, instance, user } = useContext(AuthContext);
  const form = useReportForm({
    scope: `${instance}:${user?.CODIGO ?? ""}:lost-reasons`,
    defaults: () => ({ ...getCurrentMonthRange(), channel: "" }),
    validate: validateReportPeriod,
    execute: ({ channel, ...period }: ReportPeriod & { channel: string }, signal) =>
      getLostReasons(token, { ...period, ...(channel ? { channel } : {}) }, signal),
  });
  const data = form.result;
  const loading = form.loading;

  const reasonRows = useMemo(() => (data?.byReason || []).slice(0, 10), [data]);
  const operatorRows = useMemo(() => (data?.byOperator || []).slice(0, 10), [data]);

  return (
    <ReportPageShell
      instance={instance}
      category="Comercial"
      title="Motivos de Perda"
      description="Identifique os resultados de perda nos atendimentos encerrados no período."
    >
      <ReportFormControls
        form={form}
        period={form.draft}
        disabled={!token}
        setPeriod={(period) => form.setDraft((before) => ({ ...before, ...period }))}
      >
        <TextField
          select
          label="Canal"
          size="small"
          value={form.draft.channel}
          onChange={(event) =>
            form.setDraft((before) => ({ ...before, channel: event.target.value }))
          }
        >
          <MenuItem value="">Todos</MenuItem>
          <MenuItem value="WHATSAPP">WhatsApp</MenuItem>
          <MenuItem value="TELEFONIA">Telefonia</MenuItem>
        </TextField>
      </ReportFormControls>
      <ReportQueryStatus
        query={form}
        labels={
          form.applied
            ? [
                reportPeriodLabel(form.applied),
                form.applied.channel === "WHATSAPP"
                  ? "WhatsApp"
                  : form.applied.channel === "TELEFONIA"
                    ? "Telefonia"
                    : "Todos os canais",
              ]
            : []
        }
      />
      {data && (
        <>
          <p className="ip-report-muted text-sm">
            Perdas incluem resultados marcados como cancelamento ou não compra e resultados
            cadastrados sem sinalização de avanço comercial. O canal segue a indicação de WhatsApp
            no histórico do CRM.
          </p>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              loading={loading && !data}
              label="Atendimentos finalizados"
              value={formatNumber(data.summary.totalFinishedAttendances)}
              detail={
                data.summary.unclassifiedAttendances === undefined
                  ? undefined
                  : `${formatNumber(data.summary.unclassifiedAttendances)} sem resultado identificado`
              }
            />
            <MetricCard
              loading={loading && !data}
              label="Perdas"
              value={formatNumber(data?.summary.totalLosses)}
              detail={
                data.summary.totalFinishedAttendances
                  ? `${formatPercent(data.summary.lossRate)} dos encerramentos`
                  : "Nenhum atendimento encerrado"
              }
              tone="red"
            />
            <MetricCard
              loading={loading && !data}
              label="Principal motivo"
              value={data?.summary.topReason || "-"}
              tone="amber"
            />
            <MetricCard
              loading={loading && !data}
              label="Operadores impactados"
              value={formatNumber(data?.summary.operatorsImpacted)}
              tone="blue"
            />
          </section>

          <section className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
            <ChartPanel title="Até 10 motivos com mais perdas">
              <div className="h-[340px]">
                {reasonRows.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={reasonRows} layout="vertical" margin={{ left: 42, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis
                        dataKey="resultName"
                        type="category"
                        tick={{ fontSize: 11 }}
                        width={170}
                        tickFormatter={(value) => shortLabel(String(value), 22)}
                      />
                      <Tooltip formatter={(value, name) => [formatNumber(Number(value)), name]} />
                      <Legend />
                      <Bar
                        dataKey="lossesCount"
                        name="Perdas"
                        fill="#ef4444"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState />
                )}
              </div>
            </ChartPanel>

            <ChartPanel title="Canal">
              <div className="h-[340px]">
                {data?.byChannel.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.byChannel}
                        dataKey="lossesCount"
                        nameKey="channel"
                        outerRadius={110}
                        label
                      >
                        {data.byChannel.map((row, index) => (
                          <Cell key={row.channel} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value, name) => [formatNumber(Number(value)), name]} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState />
                )}
              </div>
            </ChartPanel>
          </section>

          <section className="grid gap-6 xl:grid-cols-2">
            <ChartPanel title="Tendência diária">
              <div className="h-[300px]">
                {data?.dailySeries.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11 }}
                        tickFormatter={(value) => formatShortDate(String(value))}
                      />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(value, name) => [formatNumber(Number(value)), name]}
                        labelFormatter={(label) => formatShortDate(String(label))}
                      />
                      <Line
                        type="monotone"
                        dataKey="lossesCount"
                        name="Perdas"
                        stroke="#ef4444"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState />
                )}
              </div>
            </ChartPanel>

            <ChartPanel title="Até 10 operadores com mais perdas">
              <div className="h-[300px]">
                {operatorRows.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={operatorRows} margin={{ left: 8, right: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="operatorName"
                        tick={{ fontSize: 11 }}
                        interval={0}
                        angle={-18}
                        textAnchor="end"
                        height={70}
                        tickFormatter={(value) => shortLabel(String(value), 14)}
                      />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(value, name) => [formatNumber(Number(value)), name]} />
                      <Bar
                        dataKey="lossesCount"
                        name="Perdas"
                        fill="#f97316"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState />
                )}
              </div>
            </ChartPanel>
          </section>

          <ReportResultTable
            title="Perdas por motivo"
            searchHint="Nome do motivo"
            exportDisabled={form.locked || !data.byReason.length}
            columns={[
              { label: "Motivo" },
              { label: "Perdas", numeric: true },
              { label: "Participação (%)", numeric: true },
            ]}
            rows={data.byReason.map((row) => ({
              key: `${row.resultId ?? "none"}-${row.resultName}`,
              search: row.resultName,
              cells: [row.resultName, row.lossesCount, row.share],
            }))}
            onExport={() =>
              downloadReportCsv(
                `perdas-por-motivo-${data.periodStart}-${data.periodEnd}.csv`,
                ["Motivo", "Perdas", "Participação (%)"],
                data.byReason.map((row) => [row.resultName, row.lossesCount, row.share]),
              )
            }
          />

          <ReportResultTable
            title="Perdas por operador"
            searchHint="Identificação do operador no histórico"
            exportDisabled={form.locked || !data.byOperator.length}
            columns={[
              { label: "Operador" },
              { label: "Perdas", numeric: true },
              { label: "Participação (%)", numeric: true },
            ]}
            rows={data.byOperator.map((row) => ({
              key: row.operatorName,
              search: row.operatorName,
              cells: [row.operatorName, row.lossesCount, row.share],
            }))}
            onExport={() =>
              downloadReportCsv(
                `perdas-por-operador-${data.periodStart}-${data.periodEnd}.csv`,
                ["Operador", "Perdas", "Participação (%)"],
                data.byOperator.map((row) => [row.operatorName, row.lossesCount, row.share]),
              )
            }
          />
        </>
      )}
    </ReportPageShell>
  );
}
