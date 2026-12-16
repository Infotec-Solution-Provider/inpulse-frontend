"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";

export function useReportExecution<F, R>({
  scope,
  execute,
  validate,
}: {
  scope: string;
  execute: (filters: F, signal: AbortSignal) => Promise<R>;
  validate: (filters: F) => string | null;
}) {
  const [state, setState] = useState<{
    scope: string;
    result: R | null;
    applied: F | null;
    generatedAt: string | null;
    loading: boolean;
    error: string | null;
    failure: "validation" | "request" | null;
    failedFilters?: F;
  }>({
    scope,
    result: null,
    applied: null,
    generatedAt: null,
    loading: false,
    error: null,
    failure: null,
  });
  const pending = useRef<{ controller: AbortController; scope: string } | null>(null);
  const currentScope = useRef(scope);
  currentScope.current = scope;

  useEffect(
    () => () => {
      pending.current?.controller.abort();
      pending.current = null;
    },
    [scope],
  );

  const generate = useCallback(
    async (filters: F) => {
      if (currentScope.current !== scope || pending.current?.scope === scope) return;
      const error = validate(filters);
      if (error) {
        setState((previous) =>
          previous.scope === scope
            ? { ...previous, error, failure: "validation" }
            : {
                scope,
                result: null,
                applied: null,
                generatedAt: null,
                loading: false,
                error,
                failure: "validation",
              },
        );
        return;
      }
      const applied = structuredClone(filters);
      pending.current?.controller.abort();
      const request = { scope, controller: new AbortController() };
      pending.current = request;
      setState((previous) =>
        previous.scope === scope
          ? { ...previous, loading: true, error: null, failure: null }
          : {
              scope,
              result: null,
              applied: null,
              generatedAt: null,
              loading: true,
              error: null,
              failure: null,
            },
      );
      try {
        const result = await execute(applied, request.controller.signal);
        if (pending.current !== request || currentScope.current !== scope) return;
        setState({
          scope,
          result,
          applied,
          generatedAt: new Date().toISOString(),
          loading: false,
          error: null,
          failure: null,
        });
      } catch (cause) {
        if (
          request.controller.signal.aborted ||
          pending.current !== request ||
          currentScope.current !== scope
        )
          return;
        setState((previous) => ({
          ...previous,
          loading: false,
          error: sanitizeErrorMessage(cause) ?? "Não foi possível gerar o relatório.",
          failure: "request",
          failedFilters: applied,
        }));
      } finally {
        if (pending.current === request) pending.current = null;
      }
    },
    [execute, scope, validate],
  );

  const clearValidation = useCallback(() => {
    setState((previous) =>
      previous.scope === scope && previous.failure === "validation"
        ? { ...previous, error: null, failure: null }
        : previous,
    );
  }, [scope]);

  const cancel = useCallback(() => {
    if (pending.current?.scope !== scope) return;
    pending.current.controller.abort();
    pending.current = null;
    setState((previous) => (previous.scope === scope ? { ...previous, loading: false } : previous));
  }, [scope]);

  const active = state.scope === scope;
  const retry = useCallback(async () => {
    if (active && state.failure === "request" && state.failedFilters !== undefined) {
      await generate(state.failedFilters);
    }
  }, [active, state.failure, state.failedFilters, generate]);
  return {
    result: active ? state.result : null,
    applied: active ? state.applied : null,
    generatedAt: active ? state.generatedAt : null,
    loading: active && state.loading,
    error: active ? state.error : null,
    failure: active ? state.failure : null,
    clearValidation,
    retry,
    cancel,
    generate,
  };
}
