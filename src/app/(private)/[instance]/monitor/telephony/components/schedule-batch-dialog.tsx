"use client";

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";
import telephonyMonitorService from "@/lib/services/telephony-monitor.service";
import { crmScheduleValue } from "@/lib/components/schedule-picker/window";
import { RepurchaseDialog, parseRepurchaseError, type RepurchasePrompt } from "@/lib/components/repurchase-dialog";
import { civilScheduleValue } from "../schedule-edit";
import { batchErrorCode, batchReason, formatBatchDate, type BatchConfirmation, type BatchDestination,
  type BatchPreview, type BatchPriority, type BatchReceipt, type BatchSelection, type IndividualSchedule } from "../schedule-batch";
import type { TelephonyLookupOption } from "../types";
import TelephonyLookupDialog, { type LookupPageRequest } from "./lookup-dialog";
import { dialogPaperSx } from "../../surface";

interface Props {
  instance: string;
  ids: number[];
  publicAvailable: boolean;
  flow?: "temporary" | "review" | "reschedule";
  individual?: IndividualSchedule;
  initialCivilTime?: string;
  requireReceiptCheck?: boolean;
  renderDateHint?: (scheduledAt: string) => React.ReactNode;
  renderItemHint?: (item: BatchPreview["items"][number], scheduledAt: string) => React.ReactNode;
  validatePreview?: (preview: BatchPreview) => void;
  pending: BatchConfirmation | null;
  onPending: (value: BatchConfirmation | null) => void;
  onSaved: (receipt: Extract<BatchReceipt, { status: "applied" }>) => void;
  onClose: () => void;
}

export default function ScheduleBatchDialog({
  instance, ids, publicAvailable, flow, individual, pending, onPending, onSaved, onClose,
  initialCivilTime, requireReceiptCheck, renderDateHint, renderItemHint, validatePreview,
}: Props) {
  const [scheduledAt, setScheduledAt] = useState(() => pending?.scheduledAt ?? initialCivilTime ?? (individual?.at ? crmScheduleValue(individual.at) : ""));
  const [checkedOperation, setCheckedOperation] = useState<string>();
  const [expiresOn, setExpiresOn] = useState("");
  const [priority, setPriority] = useState<BatchPriority | "current">(flow === "reschedule" ? "current" : "normal");
  const [kind, setKind] = useState<BatchDestination["kind"]>("current");
  const [operator, setOperator] = useState<TelephonyLookupOption>();
  const [lookup, setLookup] = useState(false);
  const [preview, setPreview] = useState<BatchPreview>();
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{ prompt: RepurchasePrompt; input: BatchConfirmation } | null>(null);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const operatorButton = useRef<HTMLButtonElement>(null);
  const eligible = preview?.items.filter(item => item.reason === null) ?? [];
  const blocked = (preview?.items.length ?? 0) - eligible.length;
  const outside = eligible.filter(item => item.repurchase).length;
  const civil = civilScheduleValue(scheduledAt);
  const destination: BatchDestination | null = kind === "operator"
    ? operator ? { kind, operatorId: Number(operator.id) } : null : { kind };

  const title = individual ? "Reagendar ligação" : flow === "temporary" ? "Reagendar temporariamente" :
    flow === "review" ? "Definir agendamento definitivo" : flow === "reschedule" ? "Reagendar em lote" : "Agendar em lote";
  const validDate = civil && (flow !== "temporary" || (expiresOn.length === 10 && expiresOn >= civil.slice(0, 10)));

  function selection(ids: number[]): BatchSelection | null {
    if (!ids.length || !civil || !validDate) return null;
    if (!destination) return null;
    if (flow === "reschedule") return {
      scheduledAt: civil, scheduleIds: ids,
      ...(destination.kind === "current" ? {} : { destination }),
      ...(priority === "current" ? {} : { priority }),
    };
    const base = { scheduledAt: civil, destination };
    if (flow === "temporary") return priority === "current" ? null : { ...base, scheduleIds: ids, temporary: { expiresOn, priority } };
    if (flow === "review") return { ...base, scheduleIds: ids, resolveReview: true };
    return { ...base, customerIds: ids };
  }

  useEffect(() => () => request.current?.abort(), []);
  const loadOperators = useCallback(({ signal, ...params }: LookupPageRequest) =>
    telephonyMonitorService.scheduleBatchOperators(instance, flow === "reschedule" ? { ...params, reschedule: true } : params, signal),
    [instance, flow]);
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
      if (signal.aborted) return;
      validatePreview?.(result);
      setPreview(result);
    });
  }

  function confirm(confirmation: BatchConfirmation) {
    void perform(async signal => {
      setCheckedOperation(undefined);
      onPending(confirmation);
      try {
        const receipt = await telephonyMonitorService.confirmScheduleBatch(instance, confirmation, signal);
        if (!signal.aborted) onSaved(receipt);
      } catch (failure) {
        if (signal.aborted) return;
        const prompt = parseRepurchaseError(failure);
        if (prompt) {
          onPending(null);
          setReview({ prompt, input: confirmation });
          return;
        }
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
      else {
        setCheckedOperation(pending.operationId);
        setError("A gravação ainda não foi confirmada. Você pode consultar novamente ou repetir esta mesma confirmação.");
      }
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
            description={flow === "reschedule" ? "Pesquise pelo nome ou login do operador." : undefined}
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
                {individual ? (
                  <div className="break-words">
                    <p className="font-semibold">{individual.customer}</p>
                    <p className="ip-muted text-sm">Ligação #{individual.id}{individual.operator && ` · Operador atual: ${individual.operator}`}</p>
                  </div>
                ) : (
                  <p>{ids.length} {flow ? ids.length === 1 ? "ligação selecionada" : "ligações selecionadas" :
                    ids.length === 1 ? "cliente selecionado" : "clientes selecionados"}</p>
                )}
                {flow === "temporary" && <p>Após o último dia de validade, ligações pendentes e intactas voltam à data, prioridade, ordem e operador originais.</p>}
                <div className={flow === "reschedule" ? "grid gap-4 md:grid-cols-3" : "grid gap-3 sm:grid-cols-2"}>
                  <TextField required type="datetime-local" label="Data e hora do CRM" value={scheduledAt}
                    slotProps={{ inputLabel: { shrink: true } }} disabled={busy}
                    onChange={event => { setScheduledAt(event.target.value); invalidate(); }} />
                  <TextField select label="Destino" value={kind} disabled={busy}
                    onChange={event => { setKind(event.target.value as BatchDestination["kind"]); invalidate(); }}>
                    <MenuItem value="current">{flow ? "Manter operador da ligação" : "Operador vinculado ao cliente"}</MenuItem>
                    <MenuItem value="operator">Outro operador</MenuItem>
                    {publicAvailable && <MenuItem value="public">Agenda pública</MenuItem>}
                  </TextField>
                  {flow === "temporary" && (
                    <TextField required type="date" label="Válido até" value={expiresOn} disabled={busy}
                      slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: civil?.slice(0, 10) } }}
                      onChange={event => { setExpiresOn(event.target.value); invalidate(); }} />
                  )}
                  {(flow === "temporary" || flow === "reschedule") && (
                    <TextField select label="Prioridade" value={priority} disabled={busy}
                      onChange={event => { setPriority(event.target.value as typeof priority); invalidate(); }}>
                      {flow === "reschedule" && <MenuItem value="current">Manter prioridade atual</MenuItem>}
                      <MenuItem value="normal">Normal</MenuItem><MenuItem value="supervisor">Supervisor</MenuItem>
                    </TextField>
                  )}
                </div>
                {renderDateHint?.(scheduledAt)}
                {kind === "operator" && (
                  <Button ref={operatorButton} variant="outlined" disabled={busy} onClick={() => setLookup(true)}>
                    {operator ? `Operador: ${operator.label}` : "Selecionar operador"}
                  </Button>
                )}
                {preview && (
                  <div className="space-y-2">
                    <p role="status">{eligible.length} {eligible.length === 1 ? "apto" : "aptos"} · {blocked} {blocked === 1 ? "impedido" : "impedidos"}</p>
                    {outside > 0 && (
                      <Alert severity="warning">
                        {outside === 1 ? "1 agendamento ultrapassa" : `${outside} agendamentos ultrapassam`} o prazo de recompra.
                        {" "}Você precisará autorizar a exceção ao confirmar.
                      </Alert>
                    )}
                    <div className="overflow-x-auto">
                      <table className="ip-table w-full text-left text-sm" data-schedule-flow={flow}>
                        <thead><tr>
                          <th scope="col">Cliente</th><th scope="col">Campanha</th><th scope="col">Destino</th>
                          {flow === "reschedule" && <th scope="col">Prioridade</th>}
                          <th scope="col">Horário local</th>
                          {flow === "temporary" && <th scope="col">Retorno ao vencer</th>}<th scope="col">Situação</th>
                        </tr></thead>
                        <tbody>
                          {preview.items.map(item => (
                            <tr key={item.scheduleId ?? item.customerId}>
                              <th scope="row">
                                {item.name} <span className="ip-muted">#{item.customerId}</span>
                                {renderItemHint?.(item, scheduledAt)}
                              </th>
                              <td data-label="Campanha">{item.campaign ?? "—"}</td>
                              <td data-label="Destino">{item.destination ?? "—"}</td>
                              {flow === "reschedule" && <td data-label="Prioridade">{priority === "supervisor" ? "Supervisor" :
                                priority === "normal" ? "Normal" : "Mantida"}</td>}
                              <td data-label="Horário local">
                                {item.localAt ? formatBatchDate(item.localAt) : "—"}
                                {item.fallbackCount ? <div>Horário de Brasília aplicado por falta de localização.</div> : null}
                              </td>
                              {flow === "temporary" && <td>{item.original ?
                                <>{item.original.operator} · {item.original.scheduledAt ?
                                  formatBatchDate(item.original.scheduledAt) : "Sem data"} · Prioridade {item.original.agenda ?? "—"} · Ordem {item.original.order ?? "—"}</> : "—"}</td>}
                              <td data-label="Situação">
                                {item.repurchase ? (
                                  <>
                                    <strong>{item.reason ? "Bloqueado" : "Exige confirmação"}</strong>
                                    <div>Recompra em {item.repurchase.dueDate.split("-").reverse().join("/")} pela{" "}
                                      {item.repurchase.basis === "history" ? "média histórica" : "regra do cadastro"}.</div>
                                    <div>{item.repurchase.daysOverdue} {item.repurchase.daysOverdue === 1 ? "dia" : "dias"} além do prazo.</div>
                                  </>
                                ) : item.reason ? batchReason(item.reason) : "Apto"}
                              </td>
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
                {(!requireReceiptCheck || checkedOperation === pending.operationId) && (
                  <Button disabled={busy} onClick={() => confirm(pending)}>Repetir confirmação</Button>
                )}
                <Button disabled={busy} variant="contained" onClick={checkReceipt}>Consultar comprovante</Button>
              </>
            ) : (
              <>
                <Button disabled={busy || !ids.length || !validDate || !destination} onClick={loadPreview}>Gerar prévia</Button>
                {preview?.version && eligible.length > 0 && validDate && destination && (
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
      <RepurchaseDialog prompt={review?.prompt ?? null} busy={busy} onCancel={() => setReview(null)}
        onConfirm={repurchase => {
          if (!review) return;
          setReview(null);
          confirm({ ...review.input, repurchase });
        }} />
    </Dialog>
  );
}
