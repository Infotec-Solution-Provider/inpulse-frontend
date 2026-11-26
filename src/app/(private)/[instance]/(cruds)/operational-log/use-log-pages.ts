import { useCallback, useEffect, useRef, useState } from "react";
import type { LogPage } from "./operational-log";

type Request<Row, Cursor> = (signal: AbortSignal, cursor: Cursor | null) => Promise<LogPage<Row, Cursor>>;
type PageStatus = "loading" | "loading-more" | "ready" | "error" | "error-more";
type PageState<Row, Cursor> = LogPage<Row, Cursor> & {
  request: Request<Row, Cursor>;
  status: PageStatus;
};

function initialState<Row, Cursor>(request: Request<Row, Cursor>): PageState<Row, Cursor> {
  return { request, data: [], next: null, status: "loading" };
}

export function useLogPages<Row, Cursor>(request: Request<Row, Cursor>) {
  const [state, setState] = useState(() => initialState(request));
  const active = useRef<AbortController | null>(null);

  const load = useCallback((cursor: Cursor | null = null) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const more = cursor !== null;

    setState((previous) => more && previous.request === request
      ? { ...previous, status: "loading-more" }
      : initialState(request));

    void request(controller.signal, cursor).then((result) => {
      if (controller.signal.aborted) return;
      setState((previous) => ({
        request,
        status: "ready",
        data: more ? [...previous.data, ...result.data] : result.data,
        next: result.next,
      }));
    }).catch(() => {
      if (controller.signal.aborted) return;
      setState((previous) => ({ ...previous, status: more ? "error-more" : "error" }));
    });
  }, [request]);

  useEffect(() => {
    load();
    return () => active.current?.abort();
  }, [load]);

  const current = state.request === request ? state : initialState(request);
  const loadMore = () => {
    if (current.next !== null && current.status !== "loading-more") load(current.next);
  };
  return { ...current, reload: () => load(), loadMore };
}
