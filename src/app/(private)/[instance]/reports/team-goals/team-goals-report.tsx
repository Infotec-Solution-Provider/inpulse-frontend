"use client";

import { AuthContext } from "@/app/auth-context";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";
import { ReportResultTable } from "@/components/reports/ReportResults";
import { ReportFormControls, ReportQueryStatus } from "@/components/reports/ReportFormControls";
import { reportPeriodLabel, validateReportPeriod, type ReportPeriod } from "@/lib/reports/filters";
import { useReportForm } from "@/lib/reports/use-report-form";
import useInternalChatContext from "@/app/(private)/[instance]/internal-context";
import { getFinancialDashboard, getFinancialGoals } from "@/lib/services/marketing.service";
import { Alert, Button, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import GoalAssignments from "@/lib/components/goal-assignments";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { useContext, useMemo, useState } from "react";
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
import {
  ChartPanel,
  EmptyState,
  formatCurrencyPrecise,
  formatNumber,
  formatPercent,
  getCurrentMonthRange,
  getMonthYearFromDate,
  MetricCard,
  shortLabel,
} from "../_components/report-ui";

interface TeamGoalRow {
  operatorId: number;
  operatorName: string;
  totalCompras: number;
  totalFaturamento: number;
  ticketMedio: number;
  targetRevenue: number | null;
  targetSalesCount: number | null;
  targetAvgTicket: number | null;
  revenueProgress: number;
  revenueGap: number;
}

export default function TeamGoalsReport() {
  const { token, instance, user } = useContext(AuthContext);
  const { users } = useInternalChatContext();
  const scope = `${instance}:${user?.CODIGO ?? ""}:team-goals`;
  const form = useReportForm({
    scope,
    defaults: getCurrentMonthRange,
    validate: validateReportPeriod,
    execute: async (period: ReportPeriod, signal) => {
      const month = getMonthYearFromDate(period.startDate);
      const [dashboard, goals] = await Promise.all([
        getFinancialDashboard(token, { ...period, groupBy: "day" }, signal),
        period.startDate.slice(0, 7) === period.endDate.slice(0, 7)
          ? getFinancialGoals(token, month.year, month.month, signal)
          : Promise.resolve(null),
      ]);
      return { dashboard, goals };
    },
  });
  const { result, loading } = form;
  const dashboard = result?.dashboard ?? null;
  const goals = result?.goals ?? null;
  const [assignmentScope, setAssignmentScope] = useState<string | null>(null);
  const period = form.applied ?? form.draft;
  const spansMonths = period.startDate.slice(0, 7) !== period.endDate.slice(0, 7);
  const selectedMonth = getMonthYearFromDate(period.startDate);
  const assignmentKey = `${scope}:${selectedMonth.year}:${selectedMonth.month}`;

  const operatorOptions = useMemo(
    () =>
      users
        .filter((user) => Number.isFinite(Number(user.CODIGO)))
        .map((user) => ({
          id: Number(user.CODIGO),
          name: user.NOME || user.LOGIN || `#${user.CODIGO}`,
        }))
        .sort((left, right) => left.name.localeCompare(right.name)),
    [users],
  );

  const rows = useMemo<TeamGoalRow[]>(() => {
    const names = new Map(operatorOptions.map((operator) => [operator.id, operator.name]));
    const goalsMap = new Map((goals?.operators || []).map((goal) => [goal.operadorId, goal]));
    const rowsMap = new Map<number, TeamGoalRow>();

    for (const item of dashboard?.byOperator || []) {
      if (!item.operadorId || item.operadorId <= 0) continue;
      const goal = goalsMap.get(item.operadorId);
      const targetRevenue = goal?.targetRevenue ?? null;
      const targetSalesCount = goal?.targetSalesCount ?? null;
      const targetAvgTicket = goal?.targetAvgTicket ?? null;
      rowsMap.set(item.operadorId, {
        operatorId: item.operadorId,
        operatorName: item.operadorNome || names.get(item.operadorId) || `#${item.operadorId}`,
        totalCompras: item.totalCompras,
        totalFaturamento: item.totalFaturamento,
        ticketMedio: item.ticketMedio,
        targetRevenue,
        targetSalesCount,
        targetAvgTicket,
        revenueProgress: targetRevenue ? (item.totalFaturamento / targetRevenue) * 100 : 0,
        revenueGap: targetRevenue ? Math.max(targetRevenue - item.totalFaturamento, 0) : 0,
      });
    }

    for (const goal of goals?.operators || []) {
      if (rowsMap.has(goal.operadorId)) continue;
      rowsMap.set(goal.operadorId, {
        operatorId: goal.operadorId,
        operatorName: names.get(goal.operadorId) || `#${goal.operadorId}`,
        totalCompras: 0,
        totalFaturamento: 0,
        ticketMedio: 0,
        targetRevenue: goal.targetRevenue,
        targetSalesCount: goal.targetSalesCount,
        targetAvgTicket: goal.targetAvgTicket,
        revenueProgress: 0,
        revenueGap: goal.targetRevenue || 0,
      });
    }

    return Array.from(rowsMap.values()).sort(
      (left, right) =>
        right.totalFaturamento - left.totalFaturamento || left.operatorId - right.operatorId,
    );
  }, [dashboard, goals, operatorOptions]);

  const totalTargetRevenue = rows.reduce((sum, row) => sum + (row.targetRevenue || 0), 0);
  const totalRevenue = rows.reduce((sum, row) => sum + row.totalFaturamento, 0);
  const revenueWithTarget = rows.reduce(
    (sum, row) => sum + ((row.targetRevenue ?? 0) > 0 ? row.totalFaturamento : 0),
    0,
  );
  const teamProgress =
    totalTargetRevenue > 0 ? (revenueWithTarget / totalTargetRevenue) * 100 : null;
  const rowsWithGoal = rows.filter(
    (row) =>
      row.targetRevenue != null || row.targetSalesCount != null || row.targetAvgTicket != null,
  ).length;

  return (
    <ReportPageShell
      instance={instance}
      category="Comercial"
      title="Equipe x Metas"
      description="Compare vendas e faturamento dos operadores com as metas do mês selecionado."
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
                ...(spansMonths ? [] : [`Metas de ${selectedMonth.month}/${selectedMonth.year}`]),
              ]
            : []
        }
      />
      {form.result && (
        <>
          {spansMonths && (
            <Alert severity="info">
              Selecione um período dentro de um único mês para comparar o realizado com as metas e
              editar atribuições.
            </Alert>
          )}
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="Faturamento equipe"
              value={formatCurrencyPrecise(totalRevenue)}
              detail="Receita dos operadores listados"
              tone="green"
              loading={loading && !dashboard}
            />
            <MetricCard
              label="Meta equipe"
              value={
                rows.some((row) => row.targetRevenue != null)
                  ? formatCurrencyPrecise(totalTargetRevenue)
                  : "—"
              }
              detail={
                teamProgress === null
                  ? undefined
                  : `${formatPercent(teamProgress)} entre operadores com meta positiva`
              }
              loading={loading && !dashboard}
            />
            <MetricCard
              label="Operadores com meta"
              value={spansMonths ? "—" : formatNumber(rowsWithGoal)}
              detail={`${formatNumber(rows.length)} no painel`}
              tone="blue"
              loading={loading && !dashboard}
            />
            <MetricCard
              label="Diferença para a meta"
              value={
                teamProgress === null
                  ? "—"
                  : formatCurrencyPrecise(Math.max(totalTargetRevenue - revenueWithTarget, 0))
              }
              tone="amber"
              loading={loading && !dashboard}
            />
          </section>

          {token && user?.NIVEL === "ADMIN" && !spansMonths && (
            <div>
              <Button
                variant="contained"
                disabled={form.locked}
                onClick={() => setAssignmentScope(assignmentKey)}
              >
                Atribuir metas
              </Button>
              <CrmDialog
                open={assignmentScope === assignmentKey}
                onClose={() => setAssignmentScope(null)}
                aria-labelledby="team-goals-assignment-title"
                maxWidth="md"
                fullWidth
              >
                <DialogTitle id="team-goals-assignment-title">
                  Atribuir metas · {selectedMonth.month}/{selectedMonth.year}
                </DialogTitle>
                <DialogContent dividers>
                  <GoalAssignments
                    key={assignmentKey}
                    token={token}
                    instance={instance}
                    period={selectedMonth}
                    onSaved={() => void form.refresh()}
                  />
                </DialogContent>
                <DialogActions>
                  <Button onClick={() => setAssignmentScope(null)}>Fechar</Button>
                </DialogActions>
              </CrmDialog>
            </div>
          )}

          <ChartPanel
            title={
              spansMonths
                ? "Realizado · até 12 operadores por faturamento"
                : "Realizado versus meta · até 12 operadores por faturamento"
            }
          >
            <div className="h-[360px]">
              {rows.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rows.slice(0, 12)} margin={{ left: 8, right: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                      dataKey="operatorName"
                      tick={{ fontSize: 11 }}
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      height={78}
                      tickFormatter={(value) => shortLabel(String(value), 14)}
                    />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(value, name) => [formatCurrencyPrecise(Number(value)), name]}
                    />
                    <Legend />
                    <Bar
                      dataKey="totalFaturamento"
                      name="Realizado"
                      fill="#16a34a"
                      radius={[4, 4, 0, 0]}
                    />
                    {!spansMonths && (
                      <Bar
                        dataKey="targetRevenue"
                        name="Meta"
                        fill="#2563eb"
                        radius={[4, 4, 0, 0]}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState />
              )}
            </div>
          </ChartPanel>

          <ReportResultTable
            title="Detalhe da equipe"
            searchHint="Nome ou código do operador"
            exportDisabled={form.locked}
            columns={[
              { label: "Operador" },
              { label: "Faturamento (R$)", numeric: true },
              { label: "Meta de faturamento (R$)", numeric: true },
              { label: "Avanço (%)", numeric: true },
              { label: "Vendas", numeric: true },
              { label: "Meta de vendas", numeric: true },
              { label: "Ticket médio (R$)", numeric: true },
              { label: "Meta de ticket médio (R$)", numeric: true },
              { label: "Diferença para a meta (R$)", numeric: true },
            ]}
            rows={rows.map((row) => ({
              key: row.operatorId,
              recordReferences: { 0: { kind: "user", id: row.operatorId } },
              search: `${row.operatorName} ${row.operatorId}`,
              cells: [
                row.operatorName,
                row.totalFaturamento,
                row.targetRevenue,
                row.targetRevenue && row.targetRevenue > 0
                  ? Number(row.revenueProgress.toFixed(1))
                  : null,
                row.totalCompras,
                row.targetSalesCount,
                row.ticketMedio,
                row.targetAvgTicket,
                row.targetRevenue === null ? null : row.revenueGap,
              ],
            }))}
          />
        </>
      )}
    </ReportPageShell>
  );
}
