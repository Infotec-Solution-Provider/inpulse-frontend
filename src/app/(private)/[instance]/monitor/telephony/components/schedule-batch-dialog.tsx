"use client";

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import telephonyMonitorService from "@/lib/services/telephony-monitor.service";
import { civilScheduleValue } from "../schedule-edit";
import { batchErrorCode, batchReason, formatBatchDate, type BatchConfirmation, type BatchDestination,
  type BatchPreview, type BatchReceipt } from "../schedule-batch";
import type { TelephonyLookupOption } from "../types";
import TelephonyLookupDialog from "./lookup-dialog";
import { dialogPaperSx } from "../../surface";

interface Props {
  instance: string;
  ids: number[];
  publicAvailable: boolean;
  pending: BatchConfirmation | null;
  onPending: (value: BatchConfirmation | null) => void;
  onSaved: (receipt: Extract<BatchReceipt, { status: "applied" }>) => void;
  onClose: () => void;
}

export default function ScheduleBatchDialog({ instance, ids, publicAvailable, pending, onPending, onSaved, onClose }: Props) {
  const [scheduledAt, setScheduledAt] = useState(() => pending?.scheduledAt ?? "");
  const [kind, setKind] = useState<BatchDestination["kind"]>("current");
  const [operator, setOperator] = useState<TelephonyLookupOption>();
  const [lookup, setLookup] = useState(false);
  const [preview, setPreview] = useState<BatchPreview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const eligible = preview?.items.filter(item => item.reason === null) ?? [];
  const civil = civilScheduleValue(scheduledAt);
  const destination: BatchDestination | null = kind === "operator"
    ? operator ? { kind, operatorId: Number(operator.id) } : null : { kind };

  useEffect(() => () => request.current?.abort(), []);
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
    if (!civil || !destination) return;
    setPreview(undefined);
    void perform(async signal => {
      const result = await telephonyMonitorService.previewScheduleBatch(instance, { customerIds: ids, scheduledAt: civil, destination }, signal);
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
      if (receipt.status === "applied") onSaved(receipt);
      else setError("A gravação ainda não foi confirmada. Você pode consultar novamente ou repetir esta mesma confirmação.");
    });
  }

  function close() {
    if (busy) return;
    if (lookup) setLookup(false);
    else onClose();
  }

  return (
    <Dialog open fullWidth maxWidth="md" onClose={close} aria-labelledby="schedule-batch-title"
      slotProps={{ paper: { sx: dialogPaperSx } }}>
      <DialogTitle id="schedule-batch-title">{lookup ? "Selecionar operador" : "Agendar em lote"}</DialogTitle>
      {lookup ? (
        <TelephonyLookupDialog embedded title="Operador" multiple={false} allowEmpty={false}
          initialSelection={operator ? [operator] : []}
          loadPage={({ signal, ...params }) => telephonyMonitorService.scheduleBatchOperators(instance, params, signal)}
          onClose={() => setLookup(false)}
          onConfirm={([choice]) => { setOperator(choice); setLookup(false); invalidate(); }} />
      ) : (
        <>
          <DialogContent dividers className="space-y-4">
            {pending ? (
              <Alert severity="info">Comprovante {pending.operationId}. A consulta recupera o resultado da confirmação.</Alert>
            ) : (
              <>
                <p>{ids.length} {ids.length === 1 ? "cliente selecionado" : "clientes selecionados"}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField required type="datetime-local" label="Data e hora do CRM" value={scheduledAt}
                    slotProps={{ inputLabel: { shrink: true } }} disabled={busy}
                    onChange={event => { setScheduledAt(event.target.value); invalidate(); }} />
                  <TextField select label="Destino" value={kind} disabled={busy}
                    onChange={event => { setKind(event.target.value as BatchDestination["kind"]); invalidate(); }}>
                    <MenuItem value="current">Operador vinculado ao cliente</MenuItem>
                    <MenuItem value="operator">Outro operador</MenuItem>
                    {publicAvailable && <MenuItem value="public">Agenda pública</MenuItem>}
                  </TextField>
                </div>
                {kind === "operator" && (
                  <Button variant="outlined" disabled={busy} onClick={() => setLookup(true)}>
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
                          <th scope="col">Horário local</th><th scope="col">Situação</th>
                        </tr></thead>
                        <tbody>
                          {preview.items.map(item => (
                            <tr key={item.customerId}>
                              <th scope="row">{item.name} <span className="ip-muted">#{item.customerId}</span></th>
                              <td>{item.campaign ?? "—"}</td><td>{item.destination ?? "—"}</td>
                              <td>{item.localAt ? formatBatchDate(item.localAt) : "—"}</td>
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
                <Button disabled={busy || !civil || !destination} onClick={loadPreview}>Gerar prévia</Button>
                {preview?.version && civil && destination && (
                  <Button disabled={busy} variant="contained" onClick={() => confirm({
                    customerIds: eligible.map(item => item.customerId), scheduledAt: civil, destination,
                    operationId: preview.operationId, version: preview.version!,
                  })}>Confirmar {eligible.length} {eligible.length === 1 ? "agendamento" : "agendamentos"}</Button>
                )}
              </>
            )}
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
