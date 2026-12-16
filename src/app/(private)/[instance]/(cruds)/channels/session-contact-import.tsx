"use client";
import { OperationalIconButton as Action } from "@/lib/ui-system";
import { Check, ContactRound, RotateCw, X } from "lucide-react";

import { Alert, Chip, CircularProgress } from "@mui/material";
import { isAxiosError, type AxiosInstance } from "axios";
import { useEffect, useRef, useState } from "react";

interface ContactImportRun {
  id: string;
  state: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
  totals: { scanned: number; created: number; existing: number; skipped: number };
  createdAt: string;
  updatedAt: string;
  error: string | null;
}

interface ContactImportStatus {
  available: boolean;
  run: ContactImportRun | null;
}

const statusLabels = {
  PENDING: "Na fila",
  RUNNING: "Em andamento",
  COMPLETED: "Concluída",
  FAILED: "Falhou",
} satisfies Record<ContactImportRun["state"], string>;

const totals = {
  scanned: "Verificados",
  created: "Cadastrados",
  existing: "Já existentes",
  skipped: "Ignorados",
} satisfies Record<keyof ContactImportRun["totals"], string>;

function isInProgress(run?: ContactImportRun | null) {
  return run?.state === "PENDING" || run?.state === "RUNNING";
}

function responseStatus(error: unknown) {
  const response = isAxiosError(error) ? error : error instanceof Error ? error.cause : undefined;
  return isAxiosError(response) ? response.response?.status : undefined;
}

function isUnavailableStatus(status: number | undefined) {
  return status !== undefined && [401, 403, 404, 405, 501].includes(status);
}

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default function SessionContactImport({ api, path, disabled }: {
  api: AxiosInstance;
  path: string;
  disabled: boolean;
}) {
  const [status, setStatus] = useState<ContactImportStatus | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ message: string; previousRunId?: string } | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function check() {
      setChecking(true);
      try {
        const { data } = await api.get<ContactImportStatus>(path, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const next = { available: data?.available === true, run: data?.run ?? null };
        setStatus(next);
        setCheckError(false);
        setSubmitError(previous => previous?.previousRunId === next.run?.id ? previous : null);
        if (isInProgress(next.run)) timer = setTimeout(() => void check(), 3_000);
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isUnavailableStatus(responseStatus(error))) {
          setStatus(null);
          setCheckError(false);
        } else {
          setCheckError(true);
        }
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }

    void check();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [api, path, refreshKey]);

  const run = status?.run;
  const inProgress = isInProgress(run);
  const canSubmit = status?.available && !disabled && !checking && !checkError && !submitting && !inProgress;

  async function submit() {
    if (!confirming || !canSubmit || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const { data } = await api.post<{ run: ContactImportRun }>(path, undefined, { signal: controller.signal });
      if (!controller.signal.aborted) setStatus({ available: true, run: data.run });
    } catch (error) {
      if (controller.signal.aborted) return;
      const statusCode = responseStatus(error);
      setSubmitError({
        message: statusCode && statusCode < 500
          ? "A solicitação de importação foi recusada. Confira o status do canal e tente novamente."
          : "Não foi possível confirmar a solicitação. Confira o status antes de tentar novamente.",
        previousRunId: run?.id,
      });
    } finally {
      request.current = null;
      if (!controller.signal.aborted) {
        setChecking(true);
        setSubmitting(false);
        setConfirming(false);
        setRefreshKey(value => value + 1);
      }
    }
  }

  if (!status?.available && !run && !checkError) return null;

  const updatedAt = run ? Date.parse(run.updatedAt) : Number.NaN;
  return (
    <fieldset className="mt-4 rounded-md border border-[var(--ip-border)] px-3 pb-3 text-sm">
      <legend className="px-1 font-semibold">Contatos do WhatsApp</legend>
      <p className="text-[var(--ip-muted)]">Traga os contatos disponíveis no WhatsApp deste canal para Contatos do CRM, sem iniciar conversas.</p>
      {!status?.available && !checkError && <p className="mt-2">Importação indisponível para este canal.</p>}
      {checkError && <Alert severity="warning" className="mt-2">Não foi possível consultar o status da importação.</Alert>}
      {submitError && <Alert severity="warning" className="mt-2">{submitError.message}</Alert>}
      {run && (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2" role="status">
            <Chip size="small" color={run.state === "COMPLETED" ? "success" : run.state === "FAILED" ? "error" : "default"}
              label={statusLabels[run.state]} />
            {Number.isFinite(updatedAt) && <time dateTime={run.updatedAt} className="text-xs text-[var(--ip-muted)]">
              Atualizado em {dateFormat.format(updatedAt)}
            </time>}
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(totals) as Array<keyof ContactImportRun["totals"]>).map(key => (
              <div key={key}>
                <dt className="text-xs text-[var(--ip-muted)]">{totals[key]}</dt>
                <dd className="font-semibold">{run.totals[key].toLocaleString("pt-BR")}</dd>
              </div>
            ))}
          </dl>
          {run.state === "FAILED" && run.error && <Alert severity="error" className="mt-2">{run.error}</Alert>}
        </div>
      )}
      {confirming ? (
        <Alert severity="warning" className="mt-3">
          {run?.state === "FAILED" ? "Tentar importar novamente os contatos deste canal?" : "Importar os contatos deste canal no CRM?"}
          <div className="mt-2 flex flex-wrap gap-2">
            <Action label="Cancelar" tone="info" disabled={submitting} onClick={() => setConfirming(false)}><X/></Action>
            <Action label="Confirmar importação" tone="success" disabled={!canSubmit} onClick={() => void submit()}><Check/></Action>
          </div>
        </Alert>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {status?.available && <Action label={run?.state === "FAILED" ? "Tentar importação novamente" : "Importar contatos do WhatsApp"} tone="edit" disabled={!canSubmit} onClick={() => setConfirming(true)}><ContactRound/></Action>}
          <Action label="Atualizar status da importação" tone="info" disabled={submitting || checking} onClick={() => setRefreshKey(value => value + 1)}><RotateCw/></Action>
          {checking && <CircularProgress size={16} aria-label="Consultando o status da importação" />}
        </div>
      )}
    </fieldset>
  );
}
