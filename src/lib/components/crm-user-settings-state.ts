import { useEffect, useRef, useState } from "react";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";

export interface OperatorSettingProps {
  context: CrmRequestContext;
  userId: number;
  onDirtyChange?: (dirty: boolean) => void;
  onSavingChange?: (saving: boolean) => void;
}

function settingsMessage(failure: unknown, fallback: string) {
  if (!(failure instanceof Error)) return fallback;
  if (/^(Network Error|timeout of |Request failed with status code)/i.test(failure.message))
    return fallback;
  return failure.message || fallback;
}

export function useOperatorSettings<T>(
  { userId, context, onSavingChange }: OperatorSettingProps,
  read: (id: number, context: CrmRequestContext, signal: AbortSignal) => Promise<T>,
  accept: (snapshot: T) => void,
) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [success, setSuccess] = useState("");
  const [revision, setRevision] = useState(0);
  const current = useRef({ context, accept, read });
  current.current = { context, accept, read };
  const alive = useRef(false);
  const writing = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const captured = current.current;
    setLoading(true);
    setError("");
    setSuccess("");
    void captured
      .read(userId, captured.context, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        current.current.accept(data);
        setUncertain(false);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setError(settingsMessage(failure, "Não foi possível carregar esta configuração."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [context.instance, userId, revision]);

  useEffect(() => {
    onSavingChange?.(saving);
  }, [onSavingChange, saving]);

  async function save<R>(
    write: (auth: CrmRequestContext) => Promise<R>,
    confirm: (result: R) => void,
    message: string,
  ) {
    if (writing.current || loading || uncertain) return;
    writing.current = true;
    const auth = current.current.context;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const result = await write(auth);
      if (!alive.current) return;
      confirm(result);
      setSuccess(message);
    } catch (failure) {
      if (!alive.current) return;
      const response = (failure as { cause?: { response?: { status?: number } } })?.cause?.response;
      const needsRead = !response?.status || response.status >= 500 || response.status === 409;
      setUncertain(needsRead);
      const message = settingsMessage(
        failure,
        needsRead
          ? "Não foi possível confirmar a gravação."
          : "Não foi possível salvar a configuração.",
      );
      setError(
        needsRead ? `${message} Confira os valores salvos antes de tentar novamente.` : message,
      );
    } finally {
      writing.current = false;
      if (alive.current) setSaving(false);
    }
  }

  return {
    loading,
    saving,
    error,
    success,
    uncertain,
    save,
    reload: () => setRevision((value) => value + 1),
  };
}
