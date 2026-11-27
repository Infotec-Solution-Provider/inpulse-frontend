"use client";

import { useState, useEffect, useCallback, type ReactNode } from "react";
import Link from "next/link";
import { Alert, Button, LinearProgress } from "@mui/material";
import { isAxiosError } from "axios";

type RecordState<T> = { scope: string; data?: T; error?: string };

export function useRecord<T>(
  scope: string,
  token: string | null,
  permitted: boolean,
  load: (token: string, signal: AbortSignal) => Promise<T | undefined>,
) {
  const [result, setResult] = useState<RecordState<T>>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!permitted || !token) return;
    const controller = new AbortController();
    void load(token, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setResult(data ? { scope, data } : { scope, error: "Cadastro indisponível." });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      const cause = error instanceof Error ? error.cause : undefined;
      const status = isAxiosError(error) ? error.response?.status
        : isAxiosError(cause) ? cause.response?.status : undefined;
      setResult({
        scope,
        error: status === 401 || status === 403 || status === 404
          ? "Cadastro indisponível para este perfil ou empresa."
          : "Não foi possível carregar o cadastro.",
      });
    });
    return () => controller.abort();
  }, [attempt, load, permitted, scope, token]);
  const reload = useCallback(() => { setResult(undefined); setAttempt((value) => value + 1); }, []);
  return {
    result: permitted && result?.scope === scope ? result : undefined,
    reload,
  };
}

export function RecordPage({ title, back, children }: { title: string; back: string; children: ReactNode }) {
  return (
    <main className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <Button component={Link} href={back}>Voltar à lista</Button>
      </header>
      {children}
    </main>
  );
}

export function RecordStatus({ allowed, valid, error, onRetry }: {
  allowed: boolean;
  valid: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  if (!allowed) return <Alert severity="warning">Perfil sem acesso a este cadastro.</Alert>;
  if (!valid) return <Alert severity="warning">Código de cadastro inválido.</Alert>;
  if (error) return (
    <Alert severity="warning" action={onRetry && <Button onClick={onRetry}>Tentar novamente</Button>}>
      {error}
    </Alert>
  );
  return <LinearProgress aria-label="Carregando cadastro" />;
}

export function RecordFields({ values }: { values: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {values.map(([label, value]) => (
        <div key={label} className="rounded border border-current/15 p-3">
          <dt className="text-sm font-medium">{label}</dt>
          <dd className="break-words">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
