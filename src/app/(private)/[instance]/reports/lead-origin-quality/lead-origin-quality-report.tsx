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
import { getLeadOriginQuality } from "@/lib/services/marketing.service";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button, Tooltip as MuiTooltip } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import {
  ChartPanel,
  EmptyState,
  formatCurrency,
  formatCurrencyPrecise,
  formatNumber,
  formatPercent,
  getCurrentMonthRange,
  MetricCard,
  shortLabel,
} from "../_components/report-ui";

import { printOriginReport } from "./print-origin-report";

const COHORT_DESCRIPTION =
  "Leads cadastrados no recorte e compras desses leads no mesmo período, excluídas as canceladas.";
const SCORE_DESCRIPTION =
  "Pontuação de 0 a 100. Conversão (50%), receita por lead (30%) e ticket médio (20%) são comparados com o maior valor de cada indicador entre as origens do recorte.";
const RANKING_COLUMNS = [
  { label: "Origem" },
  { label: "Leads", numeric: true },
  { label: "Compradores", numeric: true },
  { label: "Conversão (%)", numeric: true },
  { label: "Faturamento (R$)", numeric: true },
  { label: "Ticket médio (R$)", numeric: true },
  { label: "Receita por lead (R$)", numeric: true },
  { label: "Qualidade" },
  { label: "Pontuação", numeric: true },
];

const METRIC_HELP = {
  leads: "Total de clientes cadastrados no CRM no período selecionado.",
  conversao: "Percentual de leads que efetuaram pelo menos uma compra (compradores ÷ leads).",
  faturamento: "Receita das compras não canceladas dos leads do recorte.",
  bestOrigin: SCORE_DESCRIPTION,
} as const;

function MetricLabel({ label, help }: { label: string; help: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {label}
      <MuiTooltip title={help} arrow placement="top">
        <span tabIndex={0} aria-label={help}>
          <InfoOutlinedIcon sx={{ fontSize: 14, opacity: 0.6, cursor: "help" }} />
        </span>
      </MuiTooltip>
    </span>
  );
}

export default function LeadOriginQualityReport() {
  const { token, instance, user } = useContext(AuthContext);
  const scope = `${instance}:${user?.CODIGO ?? ""}:lead-quality`;
  const form = useReportForm({
    scope,
    defaults: getCurrentMonthRange,
    validate: validateReportPeriod,
    execute: (period: ReportPeriod, signal) => getLeadOriginQuality(token, period, signal),
  });
  const data = form.result;
  const loading = form.loading;
  const dateRange = form.applied ?? form.draft;
  const [hiddenOrigins, setHiddenOrigins] = useState<Set<string>>(new Set());
  useEffect(() => setHiddenOrigins(new Set()), [data]);

  const visibleOrigins = useMemo(
    () => (data?.origins || []).filter((row) => !hiddenOrigins.has(String(row.originId ?? "none"))),
    [data, hiddenOrigins],
  );

  const chartRows = useMemo(
    () =>
      visibleOrigins.slice(0, 10).map((row) => ({
        name: row.originName,
        leads: row.leadsCount,
        compradores: row.customersWithPurchases,
        conversao: row.conversionRate,
      })),
    [visibleOrigins],
  );

  const revenueRows = useMemo(
    () =>
      visibleOrigins.slice(0, 10).map((row) => ({
        name: row.originName,
        receita: row.revenue,
        receitaPorLead: row.revenuePerLead,
      })),
    [visibleOrigins],
  );

  const toggleOrigin = useCallback((origin: string) => {
    setHiddenOrigins((prev) => {
      const next = new Set(prev);
      if (next.has(origin)) next.delete(origin);
      else next.add(origin);
      return next;
    });
  }, []);

  const clearHidden = useCallback(() => setHiddenOrigins(new Set()), []);

  const bestOrigin = data?.origins[0];
  const ranking = useMemo(
    () =>
      (data?.origins ?? []).map((row) => ({
        key: row.originId ?? "none",
        search: row.originName,
        cells: [
          row.originName,
          row.leadsCount,
          row.customersWithPurchases,
          row.conversionRate,
          row.revenue,
          row.averageTicket,
          row.revenuePerLead,
          row.qualityLabel === "Media" ? "Média" : row.qualityLabel,
          row.qualityScore,
        ],
      })),
    [data],
  );

  const handleExportCsv = useCallback(() => {
    downloadReportCsv(
      `origem-x-qualidade_${dateRange.startDate}_${dateRange.endDate}.csv`,
      RANKING_COLUMNS.map(({ label }) => label),
      ranking.map(({ cells }) => cells),
    );
  }, [dateRange, ranking]);

  const handleExportPdf = useCallback(() => {
    if (!data || !bestOrigin) return;
    const printed = printOriginReport({
      title: `Origem x Qualidade · ${reportPeriodLabel(dateRange)}`,
      method: `${COHORT_DESCRIPTION} ${SCORE_DESCRIPTION}`,
      summary: [
        `Leads cadastrados: ${formatNumber(data.summary.totalLeads)}`,
        `Conversão: ${formatPercent(data.summary.conversionRate)}`,
        `Faturamento: ${formatCurrencyPrecise(data.summary.totalRevenue)}`,
        `Maior pontuação: ${bestOrigin.originName} (${formatNumber(bestOrigin.qualityScore)}). Receita por lead: ${formatCurrencyPrecise(bestOrigin.revenuePerLead)}`,
      ],
      columns: RANKING_COLUMNS.map(({ label }) => label),
      rows: ranking.map(({ cells }) =>
        cells.map((cell) => (typeof cell === "number" ? formatNumber(cell) : cell)),
      ),
    });
    if (!printed) toast.error("Não foi possível iniciar a impressão. Tente novamente.");
  }, [bestOrigin, data, dateRange, ranking]);

  return (
    <ReportPageShell
      instance={instance}
      category="Comercial"
      title="Origem x Qualidade"
      description={COHORT_DESCRIPTION}
    >
      <ReportFormControls
        form={form}
        period={form.draft}
        setPeriod={form.setDraft}
        disabled={!token}
      />
      <ReportQueryStatus
        query={form}
        labels={form.applied ? [reportPeriodLabel(form.applied)] : []}
      />
      {form.result && (
        <>
          <div>
            <Button
              variant="outlined"
              startIcon={<PictureAsPdfIcon fontSize="small" />}
              onClick={handleExportPdf}
              disabled={form.locked || !ranking.length}
            >
              Imprimir ou salvar PDF
            </Button>
          </div>
          <div id="lead-origin-quality-report" className="grid gap-6">
            <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label={<MetricLabel label="Leads" help={METRIC_HELP.leads} />}
                value={formatNumber(data?.summary.totalLeads)}
                detail="clientes cadastrados"
                loading={loading && !data}
              />
              <MetricCard
                label={<MetricLabel label="Conversão" help={METRIC_HELP.conversao} />}
                value={formatPercent(data?.summary.conversionRate)}
                detail={`${formatNumber(data?.summary.totalCustomersWithPurchases)} com compra`}
                tone="green"
                loading={loading && !data}
              />
              <MetricCard
                label={<MetricLabel label="Faturamento" help={METRIC_HELP.faturamento} />}
                value={formatCurrencyPrecise(data?.summary.totalRevenue)}
                detail={`${formatNumber(data?.summary.totalPurchases)} compras`}
                tone="blue"
                loading={loading && !data}
              />
              <MetricCard
                label={
                  <MetricLabel label="Origem com maior pontuação" help={METRIC_HELP.bestOrigin} />
                }
                value={bestOrigin?.originName || "—"}
                detail={
                  bestOrigin
                    ? `${formatNumber(bestOrigin.qualityScore)} pontos · ${formatCurrencyPrecise(bestOrigin.revenuePerLead)} por lead`
                    : undefined
                }
                tone="amber"
                loading={loading && !data}
              />
            </section>

            {data?.origins.length ? (
              <section className="no-print flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white p-3 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <span className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Origens
                </span>
                <MuiTooltip
                  title="Clique em uma origem para ocultá-la dos gráficos."
                  arrow
                  placement="top"
                >
                  <InfoOutlinedIcon sx={{ fontSize: 14, opacity: 0.55, cursor: "help" }} />
                </MuiTooltip>
                {data.origins.map((row) => {
                  const hidden = hiddenOrigins.has(String(row.originId ?? "none"));
                  return (
                    <button
                      key={`toggle-${row.originId ?? "none"}-${row.originName}`}
                      type="button"
                      onClick={() => toggleOrigin(String(row.originId ?? "none"))}
                      aria-pressed={!hidden}
                      className={`rounded-full border px-3 py-1 text-xs transition ${
                        hidden
                          ? "border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500"
                          : "border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300"
                      }`}
                      title={hidden ? "Mostrar nos gráficos" : "Ocultar dos gráficos"}
                    >
                      {row.originName}
                    </button>
                  );
                })}
                {hiddenOrigins.size > 0 ? (
                  <button
                    type="button"
                    onClick={clearHidden}
                    className="ml-auto rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Mostrar todas ({hiddenOrigins.size} ocultas)
                  </button>
                ) : null}
              </section>
            ) : null}

            <section className="grid gap-6 xl:grid-cols-2">
              <ChartPanel title="Conversão · até 10 origens por pontuação">
                <div className="h-[340px]">
                  {chartRows.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartRows} margin={{ left: 8, right: 12 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11 }}
                          interval={0}
                          angle={-18}
                          textAnchor="end"
                          height={78}
                          tickFormatter={(value) => shortLabel(String(value), 14)}
                        />
                        <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                        <Tooltip
                          formatter={(value, name) => [
                            name === "Conversão"
                              ? formatPercent(Number(value))
                              : formatNumber(Number(value)),
                            name,
                          ]}
                        />
                        <Legend />
                        <Bar
                          yAxisId="left"
                          dataKey="leads"
                          name="Leads"
                          fill="#2563eb"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          yAxisId="left"
                          dataKey="compradores"
                          name="Compradores"
                          fill="#16a34a"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          yAxisId="right"
                          dataKey="conversao"
                          name="Conversão"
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

              <ChartPanel title="Receita · até 10 origens por pontuação">
                <div className="h-[340px]">
                  {revenueRows.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={revenueRows} margin={{ left: 8, right: 12 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11 }}
                          interval={0}
                          angle={-18}
                          textAnchor="end"
                          height={78}
                          tickFormatter={(value) => shortLabel(String(value), 14)}
                        />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip
                          formatter={(value, name) => [formatCurrency(Number(value)), name]}
                        />
                        <Legend />
                        <Bar
                          dataKey="receita"
                          name="Receita"
                          fill="#0ea5e9"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="receitaPorLead"
                          name="Receita por lead"
                          fill="#a855f7"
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

            <p className="ip-report-muted text-sm">${SCORE_DESCRIPTION}</p>
            <ReportResultTable
              title="Ranking por origem"
              columns={RANKING_COLUMNS}
              rows={ranking}
              searchHint="Nome da origem"
              exportDisabled={form.locked || !ranking.length}
              exportDescription="O CSV inclui todo o ranking no período."
              onExport={handleExportCsv}
            />
          </div>
        </>
      )}
    </ReportPageShell>
  );
}
