import { useEffect, useRef, useState } from "react";
import { Alert, Button } from "@mui/material";
import type Client from "@/lib/sdk-local/crm-administration.client";
import type { Result, Write } from "@/lib/sdk-local/schedule-transfers";
import { failure, getPending, type Pending } from "./model";

export type Completion = { action: Write["action"]; result: Result };
export function useOperation(
  api: Client,
  storageKey: string,
  onComplete: (completed: Completion) => void,
) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState<Completion | null>(null);
  const locked = useRef(false);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    setPending(getPending(storageKey));
    return () => {
      live.current = false;
    };
  }, [storageKey]);
  function clearPending() {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
    setPending(null);
  }
  async function run(command: Write | Pending, checkOnly: boolean) {
    if (locked.current || (!checkOnly && pending)) return;
    const { action, operationId } = command;
    if (!checkOnly) {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({ action, operationId }));
      } catch {
        setError("Habilite o armazenamento da sessão para poder consultar o comprovante.");
        return;
      }
    }
    locked.current = true;
    setBusy(true);
    setError("");
    setCompleted(null);
    try {
      const result = await api.scheduleTransfer(
        checkOnly ? { action: "receipt", operationId } : (command as Write),
      );
      if (!live.current) return;
      if (result.operationId !== operationId || !Array.isArray(result.items)) throw new Error();
      clearPending();
      const receipt = { action, result };
      setCompleted(receipt);
      onComplete(receipt);
    } catch (err) {
      if (!live.current) return;
      const { message, notCommitted, missingReceipt } = failure(err);
      if (checkOnly && missingReceipt) {
        clearPending();
        setError("A alteração não foi registrada. Revise a seleção antes de confirmar novamente.");
      } else if (!checkOnly && notCommitted) {
        clearPending();
        setError(message);
      } else {
        setPending({ action, operationId });
        setError(checkOnly ? message : "");
      }
    } finally {
      locked.current = false;
      if (live.current) setBusy(false);
    }
  }
  return {
    busy,
    pending,
    error,
    completed,
    blocked: busy || !!pending,
    clear: () => {
      setError("");
      setCompleted(null);
    },
    write: (command: Write) => run(command, false),
    recover: () => pending && run(pending, true),
  };
}
export type Operation = ReturnType<typeof useOperation>;
export function OperationNotice({ op }: { op: Operation }) {
  const completed = op.completed;
  const conflicts = completed?.result.items.filter((item) => item.status === "conflict") ?? [];
  const done = completed ? completed.result.items.length - conflicts.length : 0;
  return (
    <>
      {op.pending && (
        <Alert
          severity="warning"
          action={
            <Button color="inherit" disabled={op.busy} onClick={() => void op.recover()}>
              Consultar comprovante
            </Button>
          }
        >
          Aguardando confirmação. Confira o resultado antes de continuar.
        </Alert>
      )}
      {op.error && (
        <Alert severity="error" onClose={op.pending ? undefined : op.clear}>
          {op.error}
        </Alert>
      )}
      {completed && (
        <Alert severity={conflicts.length ? "warning" : "success"} onClose={op.clear}>
          {completed.action === "confirm"
            ? done === 1
              ? "1 agendamento transferido"
              : done + " agendamentos transferidos"
            : completed.action === "return"
              ? done === 1
                ? "1 agendamento devolvido"
                : done + " agendamentos devolvidos"
              : done === 1
                ? "1 programação atualizada"
                : done + " programações atualizadas"}
          .
          {!!conflicts.length && (
            <>
              {" "}
              {conflicts.length} para revisão.{" "}
              {Array.from(new Set(conflicts.map((item) => item.reason)))
                .filter(Boolean)
                .join(" ")}
            </>
          )}
        </Alert>
      )}
    </>
  );
}
