"use client";

import { Alert, Button, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import { useId, useState } from "react";

export type RepurchaseConfirmation = { confirmed: true; reason?: string };
export type RepurchasePrompt = { action: "SOLICITAR" | "CONFIRMAR" | "BLOQUEAR"; message: string };

export function parseRepurchaseError(error: unknown): RepurchasePrompt | null {
  // ApiClient can wrap an Axios error, while some callers already expose its message.
  let current = error;
  for (let depth = 0; current && depth < 3; depth++) {
    const failure = current as {
      response?: { data?: { message?: unknown; error?: unknown } };
      message?: unknown;
      cause?: unknown;
    };
    const data = failure.response?.data;
    for (const value of [data?.message, data?.error, failure.message, current]) {
      if (typeof value !== "string") continue;
      const match = value.trim().match(/^\[RECOMPRA_(SOLICITAR|CONFIRMAR|BLOQUEAR)\]\s*([\s\S]*)$/);
      if (match) return {
        action: match[1] as RepurchasePrompt["action"],
        message: match[2] || "A data escolhida ultrapassa o período de recompra do cliente.",
      };
    }
    current = failure.cause;
  }
  return null;
}

type Props = {
  prompt: RepurchasePrompt | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (repurchase: RepurchaseConfirmation) => void;
};

export function RepurchaseDialog({ prompt, ...props }: Props) {
  return prompt ? <RepurchaseContent prompt={prompt} {...props} /> : null;
}

function RepurchaseContent({ prompt, busy, onCancel, onConfirm }: Props & { prompt: RepurchasePrompt }) {
  const titleId = useId();
  const [reason, setReason] = useState("");
  const blocked = prompt.action === "BLOQUEAR";
  const request = prompt.action === "SOLICITAR";
  return (
    <Dialog open fullWidth maxWidth="sm" aria-labelledby={titleId}
      onClose={busy ? undefined : onCancel}>
      <DialogTitle id={titleId}>Agendamento fora do período de recompra</DialogTitle>
      <DialogContent dividers>
        <Alert severity={blocked ? "error" : "warning"}>{prompt.message}</Alert>
        {request && (
          <>
            <p className="my-4 text-sm">
              O agendamento só será efetivado após a aprovação de um supervisor.
              Acompanhe o pedido em Monitoria → Solicitações de recompra.
            </p>
            <TextField fullWidth autoFocus multiline minRows={2} maxRows={6}
              label="Motivo da solicitação (opcional)" disabled={busy}
              slotProps={{ htmlInput: { maxLength: 500 } }} helperText={`${reason.length}/500`}
              value={reason} onChange={(event) => setReason(event.target.value)} />
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onCancel}>{blocked ? "Fechar" : "Cancelar"}</Button>
        {!blocked && (
          <Button disabled={busy} variant="contained" onClick={() => onConfirm({
            confirmed: true, ...(request && reason.trim() ? { reason: reason.trim() } : {}),
          })}>
            {request ? "Solicitar aprovação" : "Confirmar agendamento"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
