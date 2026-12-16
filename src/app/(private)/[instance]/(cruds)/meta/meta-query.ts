import { useEffect, useRef, useState } from "react";

type QueryState<T> =
  | { phase: "loading" }
  | { phase: "failed"; message: string }
  | { phase: "ready"; data: T };

export function metaErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useMetaQuery<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<QueryState<T>>({ phase: "loading" });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    setState({ phase: "loading" });
    load(request.signal).then(
      (data) => {
        if (!request.signal.aborted) setState({ phase: "ready", data });
      },
      (error: unknown) => {
        if (request.signal.aborted) return;
        setState({ phase: "failed", message: metaErrorMessage(error, "Não foi possível consultar a Meta.") });
      },
    );
    return () => request.abort();
  }, [load, revision]);

  return {
    state,
    reload: () => {
      setState({ phase: "loading" });
      setRevision((value) => value + 1);
    },
  };
}

export function useMetaMutation() {
  const controller = useRef<AbortController | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => controller.current?.abort(), []);

  async function run<T>(
    submit: (signal: AbortSignal) => Promise<T>,
    onSuccess: (result: T) => void,
  ) {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setSaving(true);
    setError("");
    try {
      const data = await submit(request.signal);
      if (!request.signal.aborted) onSuccess(data);
    } catch (error) {
      if (!request.signal.aborted) {
        setError(metaErrorMessage(error, "Não foi possível concluir a operação na Meta."));
      }
    } finally {
      controller.current = null;
      if (!request.signal.aborted) setSaving(false);
    }
  }

  return { saving, error, setError, run };
}
