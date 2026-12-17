"use client";

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";
import telephonyMonitorService from "@/lib/services/telephony-monitor.service";
import { civilScheduleValue } from "../schedule-edit";
import { batchErrorCode, batchReason, formatBatchDate, type BatchConfirmation, type BatchDestination,
  type BatchPreview, type BatchReceipt, type BatchSelection, type TemporaryValidity } from "../schedule-batch";
import type { TelephonyLookupOption } from "../types";
import TelephonyLookupDialog, { type LookupPageRequest } from "./lookup-dialog";
import { dialogPaperSx } from "../../surface";

interface Props {
  instance: string;
  ids: number[];
  publicAvailable: boolean;
  flow?: "temporary" | "review" | "reschedule";
  pending: BatchConfirmation | null;
  onPending: (value: BatchConfirmation | null) => void;
  onSaved: (receipt: Extract<BatchReceipt, { status: "applied" }>) => void;
  onClose: () => void;
}

export default function ScheduleBatchDialog({ instance, ids, publicAvailable, flow, pending, onPending, onSaved, onClose }: Props) {
  const [scheduledAt, setScheduledAt] = useState(() => pending?.scheduledAt ?? "");
  const [expiresOn, setExpiresOn] = useState("");
  const [priority, setPriority] = useState<TemporaryValidity["priority"]>("normal");
  const [kind, setKind] = useState<BatchDestination["kind"]>("current");
  const [operator, setOperator] = useState<TelephonyLookupOption>();
  const [lookup, setLookup] = useState(false);
  const [preview, setPreview] = useState<BatchPreview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const operatorButton = useRef<HTMLButtonElement>(null);
  const eligible = preview?.items.filter(item => item.reason === null) ?? [];
  const civil = civilScheduleValue(scheduledAt);
  const destination: BatchDestination | null = kind === "operator"
    ? operator ? { kind, operatorId: Number(operator.id) } : null : { kind };

  const title = flow === "temporary" ? "Reagendar temporariamente" :
    flow === "review" ? "Definir agendamento definitivo" : flow === "reschedule" ? "Reagendar em lote" : "Agendar em lote";
  const validDate = civil && (flow !== "temporary" || (expiresOn.length === 10 && expiresOn >= civil.slice(0, 10)));

  function selection(ids: number[]): BatchSelection | null {
    if (!ids.length || !civil || !validDate) return null;
    if (flow === "reschedule") return { scheduledAt: civil, scheduleIds: ids };
    if (!destination) return null;
    const base = { scheduledAt: civil, destination };
    if (flow === "temporary") return { ...base, scheduleIds: ids, temporary: { expiresOn, priority } };
    if (flow === "review") return { ...base, scheduleIds: ids, resolveReview: true };
    return { ...base, customerIds: ids };
  }

  useEffect(() => () => request.current?.abort(), []);
  const loadOperators = useCallback(({ signal, ...params }: LookupPageRequest) =>
    telephonyMonitorService.scheduleBatchOperators(instance, params, signal), [instance]);
  const closeLookup = () => {
    setLookup(false);
    window.requestAnimationFrame(() => operatorButton.current?.focus());
  };
  const invalidate = () => { setPreview(undefined); setError(""); };

  async function perform(work: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      await work(controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(failure instanceof Error ? failure.message : "Não foi possível concluir a operação.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function loadPreview() {
    const input = selection(ids);
    if (!input) return;
    setPreview(undefined);
    void perform(async signal => {
      const result = await telephonyMonitorService.previewScheduleBatch(instance, input, signal);
      if (!signal.aborted) setPreview(result);
    });
  }

  function confirm(confirmation: BatchConfirmation) {
    void perform(async signal => {
      onPending(confirmation);
      try {
        const receipt = await telephonyMonitorService.confirmScheduleBatch(instance, confirmation, signal);
        if (!signal.aborted) onSaved(receipt);
      } catch (failure) {
        if (signal.aborted) return;
        const code = batchErrorCode(failure);
        switch (code) {
          case "TENANT_SCHEDULE_BATCH_CHANGED":
          case "TENANT_SCHEDULE_BATCH_INVALID":
          case "TENANT_SCHEDULE_BATCH_FORBIDDEN":
          case "TENANT_SCHEDULE_BATCH_DISABLED":
          case "SCHEDULE_BATCH_INSTANCE":
            // Keep the original operation after an uncertain attempt until the receipt is resolved.
            if (!pending || code === "TENANT_SCHEDULE_BATCH_CHANGED") {
              onPending(null);
              setPreview(undefined);
            }
            throw failure;
          case "SCHEDULE_BATCH_UNAVAILABLE":
            if (!pending) onPending(null);
            throw failure;
          default: throw new Error("Não foi possível confirmar a gravação. Consulte o comprovante antes de abrir outro lote.");
        }
      }
    });
  }

  function checkReceipt() {
    if (!pending) return;
    void perform(async signal => {
      const receipt = await telephonyMonitorService.scheduleBatchReceipt(instance, pending.operationId, signal);
      if (signal.aborted) return;
      if (receipt.status === "applied") {
        const bySchedule = "scheduleIds" in pending;
        const ids = bySchedule ? pending.scheduleIds : pending.customerIds;
        const appliedIds = new Set(receipt.items.map(item => bySchedule ? item.scheduleId : item.customerId));
        if (receipt.items.length === ids.length && ids.every(id => appliedIds.has(id))) onSaved(receipt);
        else setError("Não foi possível validar os itens do comprovante.");
      }
      else setError("A gravação ainda não foi confirmada. Você pode consultar novamente ou repetir esta mesma confirmação.");
    });
  }

  function close() {
    if (busy) return;
    if (lookup) closeLookup();
    else onClose();
  }

  return (
    <Dialog open fullWidth maxWidth="md" onClose={close} aria-labelledby="schedule-batch-title"
      slotProps={{ paper: { sx: dialogPaperSx } }}>
      <DialogTitle id="schedule-batch-title">{lookup ? "Selecionar operador" : title}</DialogTitle>
      {lookup ? (
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-4 sm:px-6">
          <TelephonyLookupDialog embedded title="Operador" multiple={false} allowEmpty={false}
            initialSelection={operator ? [operator] : []}
            selectionHint="Selecione um operador e confirme."
            loadPage={loadOperators}
            onClose={closeLookup}
            onConfirm={([choice]) => { setOperator(choice); closeLookup(); invalidate(); }} />
        </div>
      ) : (
        <>
          <DialogContent dividers className="space-y-4">
            {pending ? (
              <Alert severity="info">Comprovante {pending.operationId}. A consulta recupera o resultado da confirmação.</Alert>
            ) : (
              <>
                <p>{ids.length} {flow ? ids.length === 1 ? "ligação selecionada" : "ligações selecionadas" :
                  ids.length === 1 ? "cliente selecionado" : "clientes selecionados"}</p>
                {flow === "temporary" && <p>Após o último dia de validade, ligações pendentes e intactas voltam à data, prioridade, ordem e operador originais.</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField required type="datetime-local" label="Data e hora do CRM" value={scheduledAt}
                    slotProps={{ inputLabel: { shrink: true } }} disabled={busy}
                    onChange={event => { setScheduledAt(event.target.value); invalidate(); }} />
                  {flow !== "reschedule" && <TextField select label="Destino" value={kind} disabled={busy}
                    onChange={event => { setKind(event.target.value as BatchDestination["kind"]); invalidate(); }}>
                    <MenuItem value="current">{flow ? "Manter operador da ligação" : "Operador vinculado ao cliente"}</MenuItem>
                    <MenuItem value="operator">Outro operador</MenuItem>
                    {publicAvailable && <MenuItem value="public">Agenda pública</MenuItem>}
                  </TextField>}
                  {flow === "temporary" && <>
                    <TextField required type="date" label="Válido até" value={expiresOn} disabled={busy}
                      slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: civil?.slice(0, 10) } }}
                      onChange={event => { setExpiresOn(event.target.value); invalidate(); }} />
                    <TextField select label="Prioridade" value={priority} disabled={busy}
                      onChange={event => { setPriority(event.target.value as TemporaryValidity["priority"]); invalidate(); }}>
                      <MenuItem value="normal">Normal</MenuItem><MenuItem value="supervisor">Supervisor</MenuItem>
                    </TextField>
                  </>}
                </div>
                {flow !== "reschedule" && kind === "operator" && (
                  <Button ref={operatorButton} variant="outlined" disabled={busy} onClick={() => setLookup(true)}>
                    {operator ? `Operador: ${operator.label}` : "Selecionar operador"}
                  </Button>
                )}
                {preview && (
                  <div className="space-y-2">
                    <p role="status">{eligible.length} aptos · {preview.items.length - eligible.length} impedidos</p>
                    <div className="overflow-x-auto">
                      <table className="ip-table w-full text-left text-sm">
                        <thead><tr>
                          <th scope="col">Cliente</th><th scope="col">Campanha</th><th scope="col">Destino</th>
                          <th scope="col">Horário local</th>
                          {flow === "temporary" && <th scope="col">Retorno ao vencer</th>}<th scope="col">Situação</th>
                        </tr></thead>
                        <tbody>
                          {preview.items.map(item => (
                            <tr key={item.scheduleId ?? item.customerId}>
                              <th scope="row">{item.name} <span className="ip-muted">#{item.customerId}</span></th>
                              <td>{item.campaign ?? "—"}</td><td>{item.destination ?? "—"}</td>
                              <td>
                                {item.localAt ? formatBatchDate(item.localAt) : "—"}
                                {item.fallbackCount ? <div>Horário de Brasília aplicado por falta de localização.</div> : null}
                              </td>
                              {flow === "temporary" && <td>{item.original ?
                                <>{item.original.operator} · {item.original.scheduledAt ?
                                  formatBatchDate(item.original.scheduledAt) : "Sem data"} · Prioridade {item.original.agenda ?? "—"} · Ordem {item.original.order ?? "—"}</> : "—"}</td>}
                              <td>{item.reason ? batchReason(item.reason) : "Apto"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
            {error && <Alert severity="warning">{error}</Alert>}
          </DialogContent>
          <DialogActions className="flex-wrap">
            <Button disabled={busy} onClick={close}>{pending ? "Fechar" : "Cancelar"}</Button>
            {pending ? (
              <>
                <Button disabled={busy} onClick={() => confirm(pending)}>Repetir confirmação</Button>
                <Button disabled={busy} variant="contained" onClick={checkReceipt}>Consultar comprovante</Button>
              </>
            ) : (
              <>
                <Button disabled={busy || !validDate || !destination} onClick={loadPreview}>Gerar prévia</Button>
                {preview?.version && validDate && destination && (
                  <Button disabled={busy} variant="contained" onClick={() => {
                    const input = selection(eligible.map(item => flow ? item.scheduleId! : item.customerId!));
                    if (input) confirm({ ...input, operationId: preview.operationId, version: preview.version! });
                  }}>Confirmar {eligible.length} {flow
                    ? eligible.length === 1 ? "reagendamento" : "reagendamentos"
                    : eligible.length === 1 ? "agendamento" : "agendamentos"}</Button>
                )}
              </>
            )}
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
