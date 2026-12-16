"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Checkbox, FormControlLabel, MenuItem, TextField } from "@mui/material";
import { Download } from "lucide-react";
import { ReportExecutionStatus, ReportFilterPanel, ReportPageShell } from "./ReportWorkflow";
import { MonthlyRulerResults } from "./MonthlyRulerResults";
import { useReportExecution } from "@/lib/reports/use-report-execution";
import {
  civilDate, defaultRulerSelection, rulerApi, rulerCutoff, rulerFiltersKey,
  validateRuler, type RulerDay, type RulerReferences, type RulerSelection,
} from "@/lib/reports/monthly-ruler";

const basisLabel = { orders: "Pedidos não faturados", invoiced: "Registros faturados" };
const conversionLabels = ["Ativos", "Inativos recentes", "Inativos antigos", "Prospects"];

export function MonthlyRulerReport({ scope, instance, token }: { scope: string; instance: string; token: string }) {
  const [draft, setDraft] = useState(defaultRulerSelection);
  const [calendar, setCalendar] = useState<{ month: string; days: RulerDay[] }>();
  const [calendarError, setCalendarError] = useState("");
  const [calendarRetry, setCalendarRetry] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const downloadRequest = useRef<AbortController | null>(null);
  const { month } = draft;
  const api = useMemo(() => rulerApi(instance, token), [instance, token]);
  const { applied, result, loading, error, generatedAt, generate, cancel, retry } = useReportExecution({
    scope,
    execute: api.execute,
    validate: validateRuler,
  });
  const loaded = calendar?.month === month;
  const dirty = Boolean(applied && rulerFiltersKey(applied) !== rulerFiltersKey(draft));

  useEffect(() => {
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return;
    const request = new AbortController();
    setCalendarError("");
    api.calendar(month, request.signal).then((days) => {
      if (request.signal.aborted) return;
      setCalendar({ month, days });
      setDraft((old) => old.month === month
        ? { ...old, workDays: days.filter((day) => day.workDay).map((day) => day.date) }
        : old);
    }).catch((cause: unknown) => {
      if (!request.signal.aborted) setCalendarError(cause instanceof Error ? cause.message : "Calendário indisponível.");
    });
    return () => request.abort();
  }, [api, month, calendarRetry]);

  useEffect(() => () => downloadRequest.current?.abort(), [scope, token]);

  function changeMonth(value: string) {
    setCalendar(undefined);
    setDraft((old) => ({ ...old, month: value, cutoff: rulerCutoff(value), workDays: [] }));
  }

  function toggleDay(date: string, checked: boolean) {
    setDraft((old) => ({
      ...old,
      workDays: checked ? [...old.workDays, date] : old.workDays.filter((day) => date !== day),
    }));
  }

  function references(next: Partial<RulerReferences>) {
    setDraft((old) => ({ ...old, references: { ...old.references, ...next } }));
  }

  function changeConversion(index: number, value: number) {
    references({ conversion: draft.references.conversion.map((item, i) => i === index ? value : item) });
  }

  async function download() {
    if (!result || dirty || downloading || downloadRequest.current) return;
    const request = new AbortController();
    downloadRequest.current = request;
    setDownloading(true);
    setDownloadError("");
    try {
      const file = await api.workbook(result.snapshotId, request.signal);
      if (request.signal.aborted) return;
      const url = URL.createObjectURL(file);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "regua-" + result.selection.month + ".xlsx";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (cause) {
      if (!request.signal.aborted) setDownloadError(cause instanceof Error ? cause.message : "Download indisponível.");
    } finally {
      if (downloadRequest.current === request) {
        downloadRequest.current = null;
        setDownloading(false);
      }
    }
  }

  return (
    <ReportPageShell
      instance={instance}
      category="Carteiras e campanhas"
      title="Régua mensal e diária"
      actions={<Button
        variant="outlined"
        startIcon={<Download size={16} />}
        onClick={() => void download()}
        disabled={!result || dirty || downloading || loading}
      >{downloading ? "Preparando Excel…" : "Baixar modelo Excel"}</Button>}
    >
      {calendarError && <Alert severity="error" action={<Button onClick={() => setCalendarRetry((count) => count + 1)}>Recarregar</Button>}>{calendarError}</Alert>}
      {downloadError && <Alert severity="error" onClose={() => setDownloadError("")}>{downloadError}</Alert>}
      <ReportFilterPanel loading={loading} dirty={dirty} disabled={!loaded} onGenerate={() => void generate(draft)} onCancel={cancel}>
        <TextField label="Mês de referência" type="month" size="small" required
          value={month} onChange={(event) => changeMonth(event.target.value)}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: "2000-01", max: civilDate().slice(0, 7) } }} />
        <TextField label="Data de corte" type="date" size="small" required
          value={draft.cutoff} onChange={(event) => setDraft({ ...draft, cutoff: event.target.value })}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: month + "-01", max: calendar?.days.at(-1)?.date ?? draft.cutoff } }} />
        <TextField select label="Base de pedidos" value={draft.basis} size="small"
          onChange={(event) => setDraft({ ...draft, basis: event.target.value as RulerSelection["basis"] })}
          helperText="O valor e a quantidade líquidos usam a mesma base.">
          {Object.entries(basisLabel).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
        </TextField>
        <TextField label="Ticket de referência (R$)" type="number" size="small" value={draft.references.ticket}
          onChange={(event) => references({ ticket: Number(event.target.value) })}
          slotProps={{ htmlInput: { min: 0, max: 1000000, step: "0.01" } }} />
        <TextField label="Ligações por dia" type="number" size="small" value={draft.references.calls}
          onChange={(event) => references({ calls: Number(event.target.value) })}
          slotProps={{ htmlInput: { min: 0, max: 100000, step: 1 } }} />
        <TextField label="Produtividade esperada (%)" type="number" size="small" value={draft.references.productivity}
          onChange={(event) => references({ productivity: Number(event.target.value) })}
          slotProps={{ htmlInput: { min: 0, max: 100, step: "0.01" } }} />
        {conversionLabels.map((label, index) => (
          <TextField key={label} label={"Conversão · " + label + " (%)"} type="number" size="small"
            value={draft.references.conversion[index]} onChange={(event) => changeConversion(index, Number(event.target.value))}
            slotProps={{ htmlInput: { min: 0, max: 100, step: "0.01" } }} />
        ))}
        <fieldset className="min-w-0 rounded-md border p-3 [border-color:var(--ip-border-subtle)] sm:col-span-2 xl:col-span-4">
          <legend className="px-2 text-sm font-medium">Dias úteis · {draft.workDays.length}</legend>
          {loaded && calendar ? (
            <div className="grid grid-cols-3 gap-x-2 sm:grid-cols-5 xl:grid-cols-7">
              {calendar.days.map((day) => (
                <FormControlLabel key={day.date}
                  control={<Checkbox size="small" checked={draft.workDays.includes(day.date)} onChange={(_, checked) => toggleDay(day.date, checked)} />}
                  label={<span className="text-sm" title={day.holiday ?? undefined}>{day.date.slice(-2)}{day.holiday && " · Feriado"}</span>}
                />
              ))}
            </div>
          ) : <p className="ip-report-muted text-sm">{calendarError || "Carregando feriados do CRM…"}</p>}
        </fieldset>
      </ReportFilterPanel>
      <ReportExecutionStatus loading={loading} error={error} generatedAt={generatedAt} hasResult={Boolean(result)}
        labels={applied ? [applied.month, basisLabel[applied.basis], applied.workDays.length + " dias úteis"] : []}
        notices={dirty ? ["Os filtros mudaram. Gere a régua novamente para atualizar os resultados e o Excel."] : []}
        onRetry={() => void retry()} />
      {result && <MonthlyRulerResults result={result} />}
    </ReportPageShell>
  );
}
