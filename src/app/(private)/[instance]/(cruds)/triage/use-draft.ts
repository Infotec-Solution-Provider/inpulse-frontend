import { useCallback, useEffect, useRef, useState } from "react";
import type { Detail, Draft, TriageApi } from "@/lib/services/triage.service";
import { same } from "./graph";

export function useDraft(api: TriageApi, initial: Detail) {
  const [detail, setDetail] = useState(initial);
  const [draft, setDraft] = useState<Draft>({ name: initial.name, definition: initial.definition });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const current = useRef(draft),
    persisted = useRef(initial),
    inFlight = useRef<Promise<Detail> | null>(null);
  const halted = useRef(false);
  const accept = useCallback((d: Detail) => {
    persisted.current = d;
    setDetail(d);
  }, []);
  function edit(next: Draft) {
    current.current = next;
    setDraft(next);
    if (!halted.current) setError("");
  }
  function markConflict() {
    halted.current = true;
    setConflict(true);
    setError("Outro usuário atualizou este bot. Confira a nova revisão antes de continuar.");
  }
  const flush = useCallback(
    function save(): Promise<Detail> {
      if (halted.current)
        return Promise.reject(new Error("Resolva o conflito antes de continuar."));
      if (inFlight.current) return inFlight.current.then(save);
      const snapshot = current.current,
        server = persisted.current;
      if (snapshot.name === server.name && same(snapshot.definition, server.definition))
        return Promise.resolve(server);
      setSaving(true);
      const task = api
        .save(initial.channelId, initial.botId, server.revision, snapshot)
        .then((d) => {
          accept(d);
          if (current.current === snapshot) {
            const acknowledged = { name: d.name, definition: d.definition };
            current.current = acknowledged;
            setDraft(acknowledged);
          }
          setError("");
          return d;
        })
        .catch((e) => {
          if (e.cause?.response?.status === 409) {
            halted.current = true;
            setConflict(true);
          }
          setError(e.message);
          throw e;
        })
        .finally(() => {
          inFlight.current = null;
          setSaving(false);
        });
      inFlight.current = task;
      return task.then(save);
    },
    [api, initial.channelId, initial.botId, accept],
  );
  const dirty = draft.name !== detail.name || !same(draft.definition, detail.definition);
  useEffect(
    () => () => {
      void flush().catch(() => {});
    },
    [flush],
  );
  useEffect(() => {
    if (!dirty || conflict || error) return;
    const timer = setTimeout(() => {
      void flush().catch(() => {});
    }, 550);
    return () => clearTimeout(timer);
  }, [dirty, draft, conflict, error, flush]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function reload() {
    const next = await api.detail(initial.channelId, initial.botId);
    halted.current = false;
    setConflict(false);
    setError("");
    accept(next);
    edit({ name: next.name, definition: next.definition });
  }
  return {
    detail,
    draft,
    dirty,
    saving,
    error,
    conflict,
    edit,
    flush,
    accept,
    reload,
    markConflict,
  };
}
