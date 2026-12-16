"use client";

import { type FormEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle,
  LinearProgress, MenuItem, TextField,
} from "@mui/material";
import { TRANSFER_REASON_KEY, TransferReasonField } from "@/lib/components/transfer-reason";
import { chatPriorityOptions } from "@/lib/components/chat-priority";
import type { WppChatPriority } from "@/lib/sdk-local/types/whatsapp.types";
import { canTransferTo, canTransferToOperator } from "@/lib/tenant-ui-policy";
import useInternalChatContext from "../../internal-context";
import { useWhatsappContext } from "../../whatsapp-context";
import { dialogPaperSx } from "../surface";

export interface BatchTarget {
  id: number;
  title: string;
}

export type BatchAction = "priority" | "transfer" | "finish";

export const batchActionLabels = {
  priority: "Alterar urgência",
  transfer: "Transferir atendimento",
  finish: "Finalizar atendimento",
} satisfies Record<BatchAction, string>;

const fields = {
  priority: { title: "Alterar urgência em lote", label: "Urgência" },
  transfer: { title: "Transferir atendimentos em lote", label: "Atendente" },
  finish: { title: "Finalizar atendimentos em lote", label: "Resultado" },
} satisfies Record<BatchAction, { title: string; label: string }>;

type Option = { value: string | number; label: string };
type Outcome = { confirmed: number; unconfirmed: BatchTarget[]; notAttempted: number };

export default function BatchActionDialog({ action, targets, onClose, onComplete }: {
  action: BatchAction;
  targets: BatchTarget[];
  onClose: () => void;
  onComplete: () => void;
}) {
  const { updateChatPriority, transferAttendance, finishChat, tenantPolicy, wppApi, parameters, refreshParameters } = useWhatsappContext();
  const { users } = useInternalChatContext();
  const [resultOptions, setResultOptions] = useState<Option[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [value, setValue] = useState<string | number>("");
  const [reason, setReason] = useState("");
  const reasonMode = action === "transfer" ? parameters?.[TRANSFER_REASON_KEY] : undefined;
  const needsReason = reasonMode === "required" && !reason.trim();
  const [processed, setProcessed] = useState<number | null>(null);
  const [stopping, setStopping] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const request = useRef<AbortController | null>(null);
  const stopRequested = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  const field = fields[action];
  const busy = processed !== null && outcome === null;

  // The monitor remounts for a different tenant or operator.
  useLayoutEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (action === "transfer") void refreshParameters?.().catch(() => {});
  }, [action, refreshParameters]);

  useEffect(() => {
    if (action !== "finish") return;
    const request = new AbortController();
    void wppApi.current.getResults(request.signal).then((results) => {
      if (request.signal.aborted) return;
      setResultOptions(results
        .filter((result) => result.name.trim() && Number(result.COD_ACAO) !== 2)
        .map(({ id, name }) => ({ value: id, label: name })));
    }).catch(() => {
      if (!request.signal.aborted) setLoadError(true);
    });
    return () => request.abort();
  }, [action, wppApi, loadAttempt]);

  const transferOptions: Option[] = action === "transfer"
    ? [
        ...(canTransferTo(tenantPolicy, -1) ? [{ value: -1, label: "Todos os supervisores" }] : []),
        ...users.filter((user) => canTransferToOperator(tenantPolicy, user))
          .map((user) => ({ value: user.CODIGO, label: user.NOME_EXIBICAO || user.NOME })),
      ]
    : [];
  const options = action === "priority" ? chatPriorityOptions
    : action === "transfer" ? transferOptions : resultOptions;
  const latest = useRef({ updateChatPriority, transferAttendance, finishChat, options });
  latest.current = { updateChatPriority, transferAttendance, finishChat, options };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (needsReason || request.current || outcome || !options?.some((option) => option.value === value)) return;
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    setProcessed(0);
    let confirmed = 0;
    const unconfirmed: BatchTarget[] = [];
    for (const target of targets) {
      if (signal.aborted) return;
      const operations = latest.current;
      if (stopRequested.current || !operations.options?.some((option) => option.value === value)) break;
      try {
        if (action === "priority") await operations.updateChatPriority(target.id, value as WppChatPriority, signal);
        else if (action === "transfer") await operations.transferAttendance(target.id, Number(value), signal, reasonMode === "disabled" ? undefined : reason.trim() || undefined);
        else await operations.finishChat(target.id, Number(value), null, signal);
        confirmed++;
      } catch {
        unconfirmed.push(target);
      }
      if (signal.aborted) return;
      setProcessed(confirmed + unconfirmed.length);
    }
    request.current = null;
    setOutcome({ confirmed, unconfirmed, notAttempted: targets.length - confirmed - unconfirmed.length });
    onComplete();
  };

  const close = () => {
    if (!request.current) onClose();
  };

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={close} aria-labelledby={titleId}
      aria-describedby={descriptionId} slotProps={{ paper: { sx: dialogPaperSx } }}>
      <form onSubmit={submit} className="flex min-h-0 flex-col">
        <DialogTitle id={titleId}>{field.title}</DialogTitle>
        <DialogContent dividers className="flex flex-col gap-4">
          <p id={descriptionId}>
            {targets.length === 1 ? "1 conversa selecionada" : `${targets.length} conversas selecionadas`}.
          </p>
          {busy && (
            <div>
              <p role="status">{processed} de {targets.length} conversas processadas.</p>
              <LinearProgress aria-label="Progresso da ação em lote" variant="determinate"
                value={100 * processed / targets.length} />
            </div>
          )}
          {outcome && (
            <Alert severity={outcome.unconfirmed.length || outcome.notAttempted ? "warning" : "success"} role="status">
              <p>{outcome.confirmed} de {targets.length} solicitações confirmadas.</p>
              {outcome.unconfirmed.length > 0 && (
                <>
                  <p className="mt-2 font-semibold">Sem confirmação</p>
                <ul className="list-disc break-words pl-4">
                    {outcome.unconfirmed.map(({ id, title }) => <li key={id}>{title} (#{id})</li>)}
                  </ul>
                  <p className="mt-2">Confira o estado dessas conversas antes de tentar novamente.</p>
                </>
              )}
              {outcome.notAttempted > 0 && <p>Conversas sem tentativa: {outcome.notAttempted}.</p>}
            </Alert>
          )}
          {loadError && (
            <Alert severity="error" action={
              <Button color="inherit" onClick={() => { setLoadError(false); setLoadAttempt((attempt) => attempt + 1); }}>
                Tentar novamente
              </Button>
            }>
              Não foi possível carregar os resultados.
            </Alert>
          )}
          {action === "finish" && !options && !loadError && <p role="status">Carregando resultados…</p>}
          {!outcome && options && options.length > 0 && (
            <TextField select fullWidth required label={field.label} value={value}
              disabled={busy} onChange={(event) => {
                const selected = options.find((option) => String(option.value) === String(event.target.value));
                setValue(selected?.value ?? "");
              }}
              helperText={action === "finish" ? "Resultados sem agendamento." : undefined}>
              {options.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
            </TextField>
          )}
          {!outcome && <TransferReasonField mode={reasonMode} value={reason} onChange={setReason} disabled={busy} />}
          {!outcome && options?.length === 0 && (
            <Alert severity="info">
              {action === "finish" ? "Nenhum resultado sem agendamento disponível." : "Nenhum atendente disponível."}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          {outcome ? <Button onClick={close} autoFocus>Fechar</Button> : busy ? (
            <Button disabled={stopping} onClick={() => { stopRequested.current = true; setStopping(true); }}>
              {stopping ? "Aguardando a conversa atual" : "Parar após esta conversa"}
            </Button>
          ) : (
            <>
              <Button onClick={close}>Cancelar</Button>
              <Button type="submit" variant="contained" disabled={needsReason || !options?.some((option) => option.value === value)}>
                Confirmar
              </Button>
            </>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
}
