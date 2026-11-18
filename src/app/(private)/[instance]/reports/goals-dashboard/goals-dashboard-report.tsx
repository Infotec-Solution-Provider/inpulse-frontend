"use client";

import { AuthContext } from "@/app/auth-context";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";
import { ReportFormControls, ReportQueryStatus } from "@/components/reports/ReportFormControls";
import { reportPeriodLabel, validateReportPeriod, type ReportPeriod } from "@/lib/reports/filters";
import { useReportForm } from "@/lib/reports/use-report-form";
import {
  getFinancialDashboard,
  getFinancialGoals,
  upsertGeneralGoal,
} from "@/lib/services/marketing.service";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { Alert, Button, TextField } from "@mui/material";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import axios from "axios";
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
  formatCurrency,
  formatCurrencyPrecise,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatDateInput,
  getCurrentMonthRange,
  getMonthYearFromDate,
  getPreviousRange,
  MetricCard,
  ProgressBar,
  shortLabel,
} from "../_components/report-ui";

import {
  goalAmountHint,
  goalCountHint,
  parseGoalValue,
} from "@/lib/reports/commercial-goal-values";

const COLORS = ["#2563eb", "#16a34a", "#f97316", "#8b5cf6", "#06b6d4"];

function calculateProjection(startDate: string, endDate: string, currentRevenue: number) {
  const today = formatDateInput(new Date());
  if (today < startDate) return null;
  const elapsedEnd = today > endDate ? endDate : today;
  const civilDay = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
  const totalDays = civilDay(endDate) - civilDay(startDate) + 1;
  const elapsedDays = civilDay(elapsedEnd) - civilDay(startDate) + 1;
  return (currentRevenue / elapsedDays) * totalDays;
}

export default function GoalsDashboardReport() {
  const { token, instance, user } = useContext(AuthContext);
  const form = useReportForm({
    scope: `${instance}:${user?.CODIGO ?? ""}:goals`,
    defaults: getCurrentMonthRange,
    validate: validateReportPeriod,
    execute: async (period: ReportPeriod, signal) => {
      const month = getMonthYearFromDate(period.startDate);
      const previous = getPreviousRange(period);
      const [dashboard, goals] = await Promise.all([
        getFinancialDashboard(
          token,
          {
            ...period,
            groupBy: "day",
            compareStartDate: previous.startDate,
            compareEndDate: previous.endDate,
          },
          signal,
        ),
        period.startDate.slice(0, 7) === period.endDate.slice(0, 7)
          ? getFinancialGoals(token, month.year, month.month, signal)
          : Promise.resolve(null),
      ]);
      return { dashboard, goals };
    },
  });
  const { loading, result } = form;
  const dashboard = result?.dashboard ?? null;
  const goals = result?.goals ?? null;
  const dateRange = form.applied ?? form.draft;
  const spansMonths = dateRange.startDate.slice(0, 7) !== dateRange.endDate.slice(0, 7);
  const selectedMonth = getMonthYearFromDate(dateRange.startDate);
  const [saving, setSaving] = useState(false);
  const savingGoal = useRef(false);
  const [goalForm, setGoalForm] = useState({
    targetRevenue: "",
    targetSalesCount: "",
    targetAvgTicket: "",
  });
  useEffect(() => {
    const goal = goals?.general;
    setGoalForm({
      targetRevenue: String(goal?.targetRevenue ?? ""),
      targetSalesCount: String(goal?.targetSalesCount ?? ""),
      targetAvgTicket: String(goal?.targetAvgTicket ?? ""),
    });
  }, [goals]);

  const saveGoal = async () => {
    if (!token || !goals || form.locked || savingGoal.current || spansMonths) return;

    const targetRevenue = parseGoalValue(goalForm.targetRevenue);
    const targetSalesCount = parseGoalValue(goalForm.targetSalesCount, true);
    const targetAvgTicket = parseGoalValue(goalForm.targetAvgTicket);
    if (
      targetRevenue === undefined ||
      targetSalesCount === undefined ||
      targetAvgTicket === undefined
    ) {
      toast.error("Revise os valores da meta antes de salvar.");
      return;
    }

    savingGoal.current = true;
    setSaving(true);
    try {
      await upsertGeneralGoal(token, {
        year: selectedMonth.year,
        month: selectedMonth.month,
        expectedUpdatedAt: goals.general?.updatedAt ?? null,
        targetRevenue,
        targetSalesCount,
        targetAvgTicket,
      });
      toast.success("Meta geral salva.");
      await form.refresh();
    } catch (error) {
      toast.error(
        `Falha ao salvar meta geral. ${sanitizeErrorMessage(error) ?? "Tente novamente."}`,
      );
      if (axios.isAxiosError(error) && error.response?.status === 409) await form.refresh();
    } finally {
      savingGoal.current = false;
      setSaving(false);
    }
  };

  const targetRevenue = goals?.general?.targetRevenue ?? null;
  const targetSalesCount = goals?.general?.targetSalesCount ?? null;
  const targetAvgTicket = goals?.general?.targetAvgTicket ?? null;
  const revenueProgress =
    targetRevenue != null && targetRevenue > 0
      ? ((dashboard?.summary.totalFaturamento || 0) / targetRevenue) * 100
      : 0;
  const salesProgress =
    targetSalesCount != null && targetSalesCount > 0
      ? ((dashboard?.summary.totalCompras || 0) / targetSalesCount) * 100
      : 0;
  const projectedRevenue = calculateProjection(
    dateRange.startDate,
    dateRange.endDate,
    dashboard?.summary.totalFaturamento || 0,
  );
  const comparisonRevenue = dashboard?.comparison?.totalFaturamento ?? null;
  const revenueDelta =
    comparisonRevenue != null && comparisonRevenue > 0
      ? (((dashboard?.summary.totalFaturamento || 0) - comparisonRevenue) / comparisonRevenue) * 100
      : null;

  return (
    <ReportPageShell
      instance={instance}
      category="Comercial"
      title="Metas e Indicadores"
      description="Acompanhe o realizado financeiro, as metas mensais e o ritmo do período."
    >
      <ReportFormControls
        form={form}
        period={form.draft}
        setPeriod={form.setDraft}
        disabled={!token}
      />
      <ReportQueryStatus
        query={form}
        labels={
          form.applied
            ? [
                reportPeriodLabel(form.applied),
                ...(spansMonths ? [] : [`Meta de ${selectedMonth.month}/${selectedMonth.year}`]),
              ]
            : []
        }
      />
      {form.result && (
        <>
          {spansMonths && (
            <Alert severity="info">
              Selecione um período dentro de um único mês para comparar o realizado com a meta geral
              e editar a meta.
            </Alert>
          )}
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Faturamento"
              value={formatCurrencyPrecise(dashboard?.summary.totalFaturamento)}
              detail={
                revenueDelta === null
                  ? "Sem base para comparação com o período anterior"
                  : `${formatPercent(revenueDelta)} em relação a ${reportPeriodLabel(getPreviousRange(dateRange))}`
              }
              tone="green"
              loading={loading && !dashboard}
            />
            <MetricCard
              label="Compras"
              value={formatNumber(dashboard?.summary.totalCompras)}
              detail={
                targetSalesCount && targetSalesCount > 0
                  ? `${formatPercent(salesProgress)} da meta`
                  : undefined
              }
              loading={loading && !dashboard}
            />
            <MetricCard
              label="Ticket médio"
              value={formatCurrencyPrecise(dashboard?.summary.ticketMedio)}
              detail={
                targetAvgTicket != null
                  ? `Meta ${formatCurrencyPrecise(targetAvgTicket)}`
                  : "Meta não cadastrada"
              }
              tone="blue"
              loading={loading && !dashboard}
            />
            <MetricCard
              label="Projeção de faturamento"
              value={projectedRevenue === null ? "—" : formatCurrencyPrecise(projectedRevenue)}
              detail="Ritmo médio por dia corrido no período"
              tone="amber"
              loading={loading && !dashboard}
            />
          </section>

          <section className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
            {!spansMonths && (
              <ChartPanel title="Avanço da meta geral">
                <div className="grid gap-4">
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Faturamento
                      </span>
                      <span>
                        {formatCurrency(dashboard?.summary.totalFaturamento)} /{" "}
                        {targetRevenue === null ? "Sem meta" : formatCurrencyPrecise(targetRevenue)}
                      </span>
                    </div>
                    {targetRevenue && targetRevenue > 0 ? (
                      <ProgressBar value={revenueProgress} />
                    ) : null}
                  </div>
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700 dark:text-slate-200">Vendas</span>
                      <span>
                        {formatNumber(dashboard?.summary.totalCompras)} /{" "}
                        {targetSalesCount === null ? "Sem meta" : formatNumber(targetSalesCount)}
                      </span>
                    </div>
                    {targetSalesCount && targetSalesCount > 0 ? (
                      <ProgressBar value={salesProgress} />
                    ) : null}
                  </div>
                  {user?.NIVEL === "ADMIN" && (
                    <div className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                      <div className="grid gap-3 md:grid-cols-3">
                        <TextField
                          label="Meta de faturamento"
                          size="small"
                          value={goalForm.targetRevenue}
                          error={parseGoalValue(goalForm.targetRevenue) === undefined}
                          helperText={goalAmountHint}
                          inputProps={{ inputMode: "decimal" }}
                          onChange={(event) =>
                            setGoalForm((prev) => ({ ...prev, targetRevenue: event.target.value }))
                          }
                        />
                        <TextField
                          label="Meta de vendas"
                          size="small"
                          value={goalForm.targetSalesCount}
                          error={parseGoalValue(goalForm.targetSalesCount, true) === undefined}
                          helperText={goalCountHint}
                          inputProps={{ inputMode: "numeric" }}
                          onChange={(event) =>
                            setGoalForm((prev) => ({
                              ...prev,
                              targetSalesCount: event.target.value,
                            }))
                          }
                        />
                        <TextField
                          label="Meta de ticket médio"
                          size="small"
                          value={goalForm.targetAvgTicket}
                          error={parseGoalValue(goalForm.targetAvgTicket) === undefined}
                          helperText={goalAmountHint}
                          inputProps={{ inputMode: "decimal" }}
                          onChange={(event) =>
                            setGoalForm((prev) => ({
                              ...prev,
                              targetAvgTicket: event.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Button
                          variant="contained"
                          size="small"
                          disabled={saving || form.locked}
                          onClick={saveGoal}
                        >
                          Salvar meta geral
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </ChartPanel>
            )}

            <ChartPanel title="Mix financeiro">
              <div className="h-[330px]">
                {dashboard?.byTipo.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={dashboard.byTipo}
                        dataKey="totalFaturamento"
                        nameKey="tipo"
                        outerRadius={110}
                        label
                      >
                        {dashboard.byTipo.map((row, index) => (
                          <Cell
                            key={row.tipo || `tipo-${index}`}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value, name) => [formatCurrency(Number(value)), name]} />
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
            <ChartPanel title="Ritmo diário">
              <div className="h-[320px]">
                {dashboard?.byPeriod.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dashboard.byPeriod}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="periodo"
                        tick={{ fontSize: 11 }}
                        tickFormatter={(value) => formatShortDate(String(value))}
                      />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(value, name) => [
                          name === "Faturamento"
                            ? formatCurrency(Number(value))
                            : formatNumber(Number(value)),
                          name,
                        ]}
                        labelFormatter={(label) => formatShortDate(String(label))}
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="totalFaturamento"
                        name="Faturamento"
                        stroke="#2563eb"
                        strokeWidth={2}
                      />
                      <Line
                        type="monotone"
                        dataKey="totalCompras"
                        name="Compras"
                        stroke="#16a34a"
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState />
                )}
              </div>
            </ChartPanel>

            <ChartPanel title="Principais operadores por faturamento">
              <div className="h-[320px]">
                {dashboard?.byOperator.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={dashboard.byOperator.slice(0, 10)}
                      margin={{ left: 8, right: 12 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="operadorNome"
                        tick={{ fontSize: 11 }}
                        interval={0}
                        angle={-18}
                        textAnchor="end"
                        height={70}
                        tickFormatter={(value) => shortLabel(String(value), 14)}
                      />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(value, name) => [formatCurrency(Number(value)), name]} />
                      <Bar
                        dataKey="totalFaturamento"
                        name="Faturamento"
                        fill="#16a34a"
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
        </>
      )}
    </ReportPageShell>
  );
}
