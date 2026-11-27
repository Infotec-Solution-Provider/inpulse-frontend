"use client";
import RecordLink from "@/lib/components/record-link";

import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField,
} from "@mui/material";
import dayjs from "dayjs";
import { Headphones } from "lucide-react";
import { useEffect, useState } from "react";
import { HistoryRecordingPlayer } from "@/lib/telephony/call-recordings";
import { listDialerCalls, type DialerCall, type DialerCallPage, type RecordingSession } from "@/lib/telephony/call-recording-api";
import { MonitorEmptyState } from "@/lib/ui-system";
import TelephonyPagination from "./pagination";
import TelephonyToolbar, { type TelephonyMonitorSelection } from "./toolbar";

const localDateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

function callStatus(call: DialerCall) {
  if (call.state === "transferred") return "Transferida";
  if (call.state === "observation_lost") return "Sem atualização";
  if (call.endedAt) return call.answeredAt ? "Concluída" : call.state === "failed" ? "Falhou" : "Sem atendimento";
  if (call.answeredAt) return "Em ligação";
  if (call.state === "ringing") return "Chamando";
  return "Discada";
}

function duration(seconds: number | null) {
  if (seconds === null) return "—";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function DialerDestination({ call }: { call: DialerCall }) {
  return (
    <>
      {call.number}
      {call.dialedNumber && call.dialedNumber !== call.number && (
        <div className="ip-muted text-xs">Discado como {call.dialedNumber}</div>
      )}
      {call.scheduleId !== null && <div className="ip-muted text-xs">Agenda #{call.scheduleId}</div>}
    </>
  );
}

function DialerOperator({ call }: { call: DialerCall }) {
  return (
    <>
      <RecordLink reference={{ kind: "user", id: call.operatorId }}>
        {call.operatorName || `Operador #${call.operatorId}`}
      </RecordLink>
      {call.extension && <div className="ip-muted text-xs">Ramal {call.extension}</div>}
    </>
  );
}

export default function DialerMonitor({ instance, token, onModeChange, now }: RecordingSession & {
  onModeChange: (mode: TelephonyMonitorSelection) => void;
  now: number;
}) {
  const [range, setRange] = useState(() => ({
    start: dayjs().startOf("month").format("YYYY-MM-DD"), end: dayjs().format("YYYY-MM-DD"),
  }));
  const [applied, setApplied] = useState(range);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState<DialerCall | null>(null);
  const [result, setResult] = useState<{
    key: string; refresh: number; data?: DialerCallPage; error?: string; updatedAt?: number;
  } | null>(null);
  const firstDay = dayjs(range.start);
  const lastDay = dayjs(range.end);
  // Ninety-two civil days leave room for timezone transitions within the API's 93-day bound.
  const invalidRange = !range.start || !range.end || lastDay.isBefore(firstDay, "day") || lastDay.diff(firstDay, "day") >= 92;
  const key = JSON.stringify([applied.start, applied.end, page, pageSize]);
  const current = result?.key === key ? result : null;
  const isLoading = !current;
  const isRefreshing = !!current && current.refresh !== refresh;
  const items = current?.data?.items ?? [];
  const totalCount = current?.data?.totalCount ?? 0;
  const refetch = () => setRefresh(value => value + 1);
  const recordingAction = (call: DialerCall) => (
    call.recordings.length ? (
      <Button
        size="small"
        aria-label={`Escutar discagem para ${call.number}`}
        startIcon={<Headphones size={16} />}
        onClick={() => setSelected(call)}
        sx={{ minHeight: { xs: 44, lg: 0 } }}
      >
        Escutar
      </Button>
    ) : <span className="ip-muted">Sem áudio</span>
  );

  useEffect(() => {
    const controller = new AbortController();
    listDialerCalls({ instance, token }, {
      from: dayjs(applied.start).startOf("day").toISOString(),
      to: dayjs(applied.end).add(1, "day").startOf("day").toISOString(),
      page, pageSize,
    }, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      const lastPage = Math.max(1, Math.ceil(data.totalCount / pageSize));
      if (page > lastPage) setPage(lastPage);
      else setResult({ key, refresh, data, updatedAt: Date.now() });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, refresh, error: "Não foi possível consultar as discagens." });
    });
    return () => controller.abort();
  }, [applied, instance, key, page, pageSize, refresh, token]);

  useEffect(() => {
    if (!autoRefresh || selected || isLoading || isRefreshing) return;
    const timer = window.setTimeout(() => {
      if (document.visibilityState !== "hidden") setRefresh(value => value + 1);
    }, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") setRefresh(value => value + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [autoRefresh, selected, isLoading, isRefreshing, current]);

  return (
    <section className="ip-page flex min-h-0 w-full min-w-0 flex-col gap-4 lg:h-full lg:overflow-hidden" aria-label="Monitoria de telefonia">
      <TelephonyToolbar mode="dialer" onModeChange={onModeChange} now={now} state={{
        autoRefresh, setAutoRefresh, autoRefreshPaused: selected !== null, refetch,
        totalCount, isLoading, isRefreshing, lastUpdatedAt: current?.updatedAt ?? null,
        retryAfterUntil: null, summary: null,
      }} />
      <form className="grid grid-cols-2 items-center gap-3 sm:flex sm:flex-wrap" onSubmit={event => {
        event.preventDefault();
        if (invalidRange) return;
        setPage(1);
        setApplied(range);
        refetch();
      }}>
        <TextField className="min-w-0" size="small" label="Data inicial" type="date" required value={range.start}
          slotProps={{ inputLabel: { shrink: true } }}
          onChange={event => setRange({ ...range, start: event.target.value })} />
        <TextField className="min-w-0" size="small" label="Data final" type="date" required value={range.end}
          slotProps={{ inputLabel: { shrink: true } }}
          onChange={event => setRange({ ...range, end: event.target.value })} />
        <Button className="col-span-2 min-h-11 sm:min-h-0" type="submit" variant="outlined" disabled={invalidRange}>Aplicar período</Button>
        {invalidRange && <span className="ip-muted col-span-2 text-sm" role="status">Informe um período de até 92 dias.</span>}
      </form>

      {current?.error && <Alert severity="error">{current.error}</Alert>}
      {isLoading && <Skeleton variant="rounded" height={180} aria-label="Carregando discagens" />}
      {current?.data && !items.length && <MonitorEmptyState
        title={current.data.available ? "Nenhuma discagem no período" : "Histórico do discador indisponível"}
        description={current.data.available ? "Altere o período ou atualize a lista." : "O histórico depende do registro de chamadas da telefonia web."}
        onRefresh={refetch} busy={isRefreshing}
      />}
      {!!items.length && <>
        <TableContainer className="hidden min-h-0 flex-1 lg:block">
          <Table stickyHeader size="small" aria-label="Discagens do CRM">
            <TableHead><TableRow>
              <TableCell>Data e hora</TableCell>
              <TableCell>Destino</TableCell>
              <TableCell>Operador</TableCell>
              <TableCell>Situação</TableCell>
              <TableCell>Duração</TableCell>
              <TableCell>Gravação</TableCell>
            </TableRow></TableHead>
            <TableBody>{items.map(call => (
              <TableRow key={call.id} hover>
                <TableCell className="whitespace-nowrap">{localDateTime.format(new Date(call.sentAt))}</TableCell>
                <TableCell>
                  <DialerDestination call={call} />
                </TableCell>
                <TableCell>
                  <DialerOperator call={call} />
                </TableCell>
                <TableCell>{callStatus(call)}</TableCell>
                <TableCell className="tabular-nums">{duration(call.durationSeconds)}</TableCell>
                <TableCell className="whitespace-nowrap">{recordingAction(call)}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </TableContainer>
        <ul className="min-w-0 space-y-3 lg:hidden" role="list" aria-label="Discagens do CRM">
          {items.map(call => (
            <li key={call.id} className="ip-result-card min-w-0 space-y-3 p-3 text-sm">
              <div className="ip-telephony-metadata flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <time dateTime={call.sentAt}>{localDateTime.format(new Date(call.sentAt))}</time>
                <span>{callStatus(call)}</span>
              </div>
              <dl className="grid grid-cols-2 gap-3 break-words">
                <div className="min-w-0">
                  <dt className="ip-muted">Destino</dt>
                  <dd className="mt-1"><DialerDestination call={call} /></dd>
                </div>
                <div className="min-w-0">
                  <dt className="ip-muted">Operador</dt>
                  <dd className="mt-1"><DialerOperator call={call} /></dd>
                </div>
              </dl>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <dl className="flex gap-1">
                  <dt className="ip-muted">Duração</dt>
                  <dd className="tabular-nums">{duration(call.durationSeconds)}</dd>
                </dl>
                {recordingAction(call)}
              </div>
            </li>
          ))}
        </ul>
        <TelephonyPagination state={{ page, pageSize, totalCount, isLoading, setPage, setPageSize: size => {
          setPage(1);
          setPageSize(size);
        } }} />
      </>}
      {selected && <Dialog open fullWidth maxWidth="xs" onClose={() => setSelected(null)} aria-labelledby="dialer-recording-title">
        <DialogTitle id="dialer-recording-title">Gravação da discagem</DialogTitle>
        <DialogContent dividers>
          <HistoryRecordingPlayer session={{ instance, token }} recordings={selected.recordings} />
        </DialogContent>
        <DialogActions><Button onClick={() => setSelected(null)}>Fechar</Button></DialogActions>
      </Dialog>}
    </section>
  );
}
