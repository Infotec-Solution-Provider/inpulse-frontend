"use client";

import { useState } from "react";
import { Alert, MenuItem, Tab, Tabs, TextField } from "@mui/material";
import { portfolioLabels, type Portfolio, type RulerMetrics, type RulerResult } from "@/lib/reports/monthly-ruler";
import { ReportResultChart, ReportResultTable } from "./ReportResults";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percentage = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
export const rulerMoney = (value: number | null) => value === null ? "—" : currency.format(value / 100);
const percent = (value: number | null) => value === null ? "—" : percentage.format(value) + "%";
const dateLabel = (date: string) => date.split("-").reverse().join("/");
const number = (label: string) => ({ label, numeric: true });
const metricsColumns = [
  number("Ligações"), number("Clientes"), number("Contatos"), number("Pedidos"), number("Cancelados"),
  number("Pedidos líquidos"), number("Vendido"), number("Cancelado"), number("Vendido líquido"), number("Faturado"),
  number("Ticket líquido"), number("Conversão"), number("Produtividade"),
];
function metricValues(metrics: RulerMetrics) {
  return [
    metrics.calls, metrics.clients, metrics.contacts, metrics.orders, metrics.cancelledOrders, metrics.netOrders,
    metrics.soldCents, metrics.cancelledCents, metrics.netCents, metrics.invoicedCents, metrics.netTicketCents,
    metrics.conversion, metrics.productivity,
  ];
}
function metricCells(metrics: RulerMetrics) {
  return [
    ...metricValues(metrics).slice(0, 6),
    rulerMoney(metrics.soldCents), rulerMoney(metrics.cancelledCents), rulerMoney(metrics.netCents),
    rulerMoney(metrics.invoicedCents), rulerMoney(metrics.netTicketCents), percent(metrics.conversion), percent(metrics.productivity),
  ];
}

function MonthlyRows({ result }: { result: RulerResult }) {
  const { totals, operators, portfolios, selection, passed } = result;
  const cards = [
    ["Meta da equipe", rulerMoney(totals.goalCents)],
    ["Deveria ter hoje", rulerMoney(totals.expectedCents)],
    ["Vendido líquido", rulerMoney(totals.netCents)],
    ["Falta para a meta", rulerMoney(totals.goalGapCents)],
    ["Ticket líquido", rulerMoney(totals.netTicketCents)],
    ["Dias úteis passados", passed + " de " + selection.workDays.length],
  ];
  return <>
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map(([label, value]) => <div className="ip-report-panel" key={label}>
        <dt className="ip-report-muted text-sm">{label}</dt>
        <dd className="mt-1 text-lg font-semibold">{value}</dd>
      </div>)}
    </dl>
    {totals.operatorsWithoutGoal > 0 && (
      <Alert severity="warning">Há {totals.operatorsWithoutGoal} operador(es) com meta mensal ausente ou divergente no CRM.</Alert>
    )}
    <ReportResultTable
      key="operators"
      title="Indicadores por operador"
      searchHint="Nome, turno ou código"
      columns={[{ label: "Operador" }, { label: "Turno" }, number("Meta mensal"), number("Meta diária"), number("Deveria ter hoje"), ...metricsColumns]}
      rows={operators.map((row) => ({
        key: row.id,
        cells: [row.name, row.shift ?? "—", rulerMoney(row.goalCents), rulerMoney(row.dailyGoalCents), rulerMoney(row.expectedCents), ...metricCells(row)],
        sortValues: [row.name, row.shift, row.goalCents, row.dailyGoalCents, row.expectedCents, ...metricValues(row)],
        recordReferences: { 0: { kind: "user", id: row.id } },
        search: [row.name, row.shift, row.id].join(" "),
      }))}
      exportDisabled
    />
    <ReportResultTable
      key="portfolios"
      title="Indicadores por carteira"
      searchHint="Nome da carteira"
      columns={[{ label: "Carteira" }, number("Referência de conversão"), ...metricsColumns]}
      rows={portfolios.map((row, index) => ({
        key: row.portfolio,
        cells: [portfolioLabels[row.portfolio], percent(selection.references.conversion[index] ?? null), ...metricCells(row)],
        sortValues: [portfolioLabels[row.portfolio], selection.references.conversion[index] ?? null, ...metricValues(row)],
        search: portfolioLabels[row.portfolio],
      }))}
      exportDisabled
    />
    <div className="grid gap-4 lg:grid-cols-2">
      <ReportResultChart
        title="Vendido líquido no ano" metric="Vendido líquido"
        points={result.annual.map((row) => ({ label: String(row.month).padStart(2, "0"), total: row.netCents / 100 }))}
        formatValue={(value) => currency.format(value)}
      />
      <ReportResultChart
        title="Faturamento por UF" metric="Faturamento"
        points={result.states.map((row) => ({ label: row.state, total: row.invoicedCents / 100 }))}
        formatValue={(value) => currency.format(value)}
      />
    </div>
    <ReportResultTable
      key="reasons"
      title="Resultados e motivos"
      searchHint="Nome ou grupo do resultado"
      columns={[{ label: "Resultado" }, { label: "Grupo" }, number("Ocorrências")]}
      rows={result.reasons.map((reason) => {
        const groups = [
          Number(reason.contact) !== 1 && "Sem contato",
          Number(reason.noPurchase) === 1 && "Não compra",
          Number(reason.negotiation) === 1 && "Negociação",
          Number(reason.purchase) === 1 && "Compra",
        ].filter(Boolean).join(", ") || "Outros";
        return { key: reason.id, cells: [reason.name, groups, reason.count], search: reason.name + " " + groups };
      })}
      exportDisabled
    />
  </>;
}

function DailyRows({ result }: { result: RulerResult }) {
  const [date, setDate] = useState(result.selection.cutoff);
  const [group, setGroup] = useState<"all" | Portfolio>("all");
  const lookup = new Map(result.operators.map((operator) => [operator.id, operator]));
  const lines = result.daily.filter((row) => row.date === date && (group === "all" || row.portfolio === group));
  const total = result.dailyTotals.find((row) => row.date === date && row.portfolio === group);
  return <>
    <div className="ip-report-panel grid gap-3 sm:grid-cols-2">
      <TextField select size="small" label="Dia da régua" value={date} onChange={(event) => setDate(event.target.value)}>
        {result.calendar.map((day) => (
          <MenuItem key={day.date} value={day.date}>{dateLabel(day.date)}{day.workDay ? " · Dia útil" : " · Dia não útil"}</MenuItem>
        ))}
      </TextField>
      <TextField select size="small" label="Carteira" value={group} onChange={(event) => setGroup(event.target.value as "all" | Portfolio)}>
        <MenuItem value="all">Todas</MenuItem>
        {Object.entries(portfolioLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
      </TextField>
    </div>
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {(group === "all" ? [["Meta diária da equipe", rulerMoney(result.totals.dailyGoalCents)]] : []).concat([
        ["Vendido líquido no dia", rulerMoney(total?.netCents ?? 0)],
        ["Pedidos líquidos no dia", String(total?.netOrders ?? 0)],
        ["Ticket líquido no dia", rulerMoney(total?.netTicketCents ?? null)],
      ]).map(([label, value]) => (
        <div className="ip-report-panel" key={label}>
          <dt className="ip-report-muted text-sm">{label}</dt>
          <dd className="mt-1 text-lg font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
    <ReportResultTable
      key={date + group}
      title="Indicadores do dia"
      columns={[{ label: "Operador" }, { label: "Carteira" }, number("Meta diária"), ...metricsColumns]}
      searchHint="Operador ou carteira"
      rows={lines.map((row) => {
        const operator = lookup.get(row.operatorId);
        const name = operator?.name ?? "Operador #" + row.operatorId;
        const goal = operator?.dailyGoalCents ?? null;
        return {
          key: row.operatorId + ":" + row.portfolio,
          cells: [name, portfolioLabels[row.portfolio], rulerMoney(goal), ...metricCells(row)],
          sortValues: [name, portfolioLabels[row.portfolio], goal, ...metricValues(row)],
          recordReferences: { 0: { kind: "user", id: row.operatorId } },
          search: name + " " + portfolioLabels[row.portfolio],
        };
      })}
      exportDisabled
    />
  </>;
}

export function MonthlyRulerResults({ result }: { result: RulerResult }) {
  const [view, setView] = useState<"monthly" | "daily">("monthly");
  return <>
    <Tabs value={view} onChange={(_, value: "monthly" | "daily") => setView(value)} aria-label="Visões da régua">
      <Tab label="Mensal" value="monthly" />
      <Tab label="Diária" value="daily" />
    </Tabs>
    {view === "monthly" ? <MonthlyRows result={result} /> : <DailyRows result={result} key={result.snapshotId} />}
  </>;
}
