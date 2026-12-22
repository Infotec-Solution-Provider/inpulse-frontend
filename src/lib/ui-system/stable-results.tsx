"use client";
import { useEffect, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import "./stable-results.css";

type QueryOptions<T> = {
  scopeKey: string | number;
  enabled?: boolean;
  revision?: number;
  debounceMs?: number;
  onSuccess?: (data: T) => void;
};

/**
 * Passe callbacks estáveis e delimite o escopo pelo usuário, empresa e origem
 * (também podem ser a key do componente). Use display apenas para desenhar
 * os resultados. Só data corresponde à consulta atual e pode autorizar ações.
 */
export function useStableResults<T>(
  request: () => Promise<T>,
  { scopeKey, enabled = true, revision = 0, debounceMs = 0, onSuccess }: QueryOptions<T>,
) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{
    request: typeof request;
    scopeKey: string | number;
    revision: number;
    attempt: number;
    data?: T;
    error?: unknown;
  }>();
  useEffect(() => {
    if (!enabled) {
      setResponse(undefined);
      return;
    }
    setResponse((previous) => (previous?.scopeKey === scopeKey ? previous : undefined));
    let active = true;
    // Até sem debounce, o primeiro ciclo pode ser descartado na montagem do React.
    const timer = window.setTimeout(async () => {
      const key = { request, scopeKey, revision, attempt };
      try {
        const data = await request();
        if (!active) return;
        onSuccess?.(data);
        setResponse({ ...key, data });
      } catch (error) {
        if (active) setResponse({ ...key, error });
      }
    }, debounceMs);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [request, enabled, scopeKey, revision, attempt, debounceMs, onSuccess]);

  const last = enabled && response?.scopeKey === scopeKey ? response : undefined;
  const current =
    last?.request === request && last.revision === revision && last.attempt === attempt
      ? last
      : undefined;
  const loading = enabled && !current;
  return {
    data: current?.data,
    display: last?.data,
    loading,
    refreshing: loading && last?.data !== undefined,
    initialLoading: loading && last?.data === undefined,
    failed: !!current && "error" in current,
    error: current?.error,
    retry: () => setAttempt((value) => value + 1),
  };
}

type StableResultsProps = ComponentPropsWithoutRef<"div"> & {
  loading: boolean;
  refreshing: boolean;
  label: string;
  delayMs?: number;
  placeholder?: ReactNode;
};

/** Apenas os resultados ficam inertes. Filtros e controles de fechamento ficam fora. */
export function StableResults({
  loading,
  refreshing,
  label,
  delayMs = 180,
  placeholder = <ResultSkeleton />,
  className = "",
  children,
  ...props
}: StableResultsProps) {
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    if (!loading) {
      setDelayed(false);
      return;
    }
    const timer = window.setTimeout(() => setDelayed(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [loading, delayMs]);
  const show = loading && delayed;
  return (
    <>
      <div {...props} className={`ip-stable-results ${className}`} aria-busy={loading}>
        <div className="ip-stable-track" data-active={show} aria-hidden="true" />
        <div className="ip-stable-content" inert={loading} data-dimmed={loading && refreshing}>
          {loading && !refreshing ? placeholder : children}
        </div>
      </div>
      <span className="ip-stable-status" role="status" aria-atomic="true">
        {show ? label : ""}
      </span>
    </>
  );
}

export function ResultSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="ip-stable-skeleton" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} />
      ))}
    </div>
  );
}
