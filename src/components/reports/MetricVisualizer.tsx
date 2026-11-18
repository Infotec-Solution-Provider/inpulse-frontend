"use client";

import { Alert, CircularProgress, Typography } from "@mui/material";
import type { Metric, QueryResult } from "@/types/reports";
import { ReportResultChart, ReportResultTable } from "./ReportResults";

interface Props {
  metric: Metric;
  data?: QueryResult;
  status: "idle" | "pending" | "done" | "failed";
  error?: string;
}

export function MetricVisualizer({ metric, data, status, error }: Props) {
  const display = (value: unknown) =>
    typeof value === "number" ? value : value == null ? null : String(value);
  const rows = data?.rows ?? [];
  const columns = data?.columns ?? [];
  const xKey = metric.groupBy ?? columns[0];
  const yKey = columns.includes("value") ? "value" : columns.find((column) => column !== xKey);
  const points = rows.flatMap((row) => {
    const value = yKey ? row[yKey] : null;
    if (value == null || value === "" || (typeof value !== "number" && typeof value !== "string"))
      return [];
    const total = Number(value);
    return Number.isFinite(total)
      ? [{ label: xKey && xKey !== yKey ? String(row[xKey] ?? "Sem grupo") : "Total", total }]
      : [];
  });
  const chartType =
    metric.visualizationType === "line"
      ? "line"
      : metric.visualizationType === "pie"
        ? "pie"
        : "bar";
  const canChart =
    points.length === rows.length &&
    points.length > 0 &&
    (chartType !== "pie" ||
      (points.length <= 12 &&
        points.every(({ total }) => total >= 0) &&
        points.some(({ total }) => total > 0)));
  const heading = <h2 className="ip-report-section-title pr-8">{metric.name}</h2>;

  if (status !== "done" || rows.length === 0) {
    return (
      <section className="ip-report-panel h-full" aria-label={metric.name}>
        {heading}
        {status === "pending" ? (
          <CircularProgress size={24} aria-label="Carregando métrica" />
        ) : status === "failed" ? (
          <Alert severity="error">{error ?? "A consulta desta métrica falhou."}</Alert>
        ) : (
          <p className="ip-report-muted mt-2 text-sm">
            {status === "idle"
              ? "Aguardando geração."
              : "Nenhum registro para o período informado."}
          </p>
        )}
      </section>
    );
  }

  if (metric.visualizationType === "card" && !metric.groupBy) {
    const value = display(rows[0]?.[yKey ?? columns[0] ?? ""]);
    return (
      <section className="ip-report-panel h-full" aria-label={metric.name}>
        {heading}
        <Typography variant="h4" color="primary" fontWeight={700} sx={{ mt: 2 }}>
          {typeof value === "number" ? value.toLocaleString("pt-BR") : (value ?? "—")}
        </Typography>
      </section>
    );
  }

  const limited = data?.truncated ? "Exibindo os primeiros 500 grupos da consulta." : undefined;
  if (metric.visualizationType !== "table" && metric.visualizationType !== "card" && canChart) {
    return (
      <ReportResultChart
        title={metric.name}
        points={points}
        metric="Valor"
        initialType={chartType}
        note={limited}
      />
    );
  }

  return (
    <>
      {limited && <Alert severity="info">{limited}</Alert>}
      <ReportResultTable
        title={metric.name}
        searchHint="Busca nos valores"
        exportDisabled
        columns={columns.map((label) => ({ label, numeric: label === yKey }))}
        rows={rows.map((row, index) => ({
          key: index,
          search: columns.map((column) => display(row[column])).join(" "),
          cells: columns.map((column) => display(row[column])),
        }))}
      />
    </>
  );
}
