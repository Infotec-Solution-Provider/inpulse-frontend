"use client";
import { SearchHighlight } from "@/lib/components/search-highlight";

import { Alert, Button, Skeleton } from "@mui/material";
import { MonitorEmptyState } from "@/lib/ui-system";
import type { ReactNode } from "react";
import { MonitorPageControls } from "../(components)/monitor-pagination";
import type { CrmMonitorPage } from "./crm-monitor-data";
import type { useCrmMonitorQuery } from "./use-crm-monitor-query";

export default function MonitorResults<Data extends CrmMonitorPage<unknown>>({
  state,
  label,
  empty,
  children,
}: {
  state: ReturnType<typeof useCrmMonitorQuery<Data>>;
  label: string;
  empty: string;
  children: ReactNode;
}) {
  return (
    <>
      {state.error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={state.refresh} disabled={state.rateLimited}>
              Tentar novamente
            </Button>
          }
        >
          {state.error}
        </Alert>
      )}
      <div aria-label={label} aria-busy={state.isLoading} className="min-h-0 min-w-0 flex-1 overflow-auto">
        {state.isLoading ? (
          <div role="status" aria-label="Carregando resultados" className="grid gap-2">
            {[1, 2, 3, 4].map((row) => <Skeleton key={row} variant="rounded" height={52} />)}
          </div>
        ) : state.data?.items.length ? children : state.data ? (
          <MonitorEmptyState title={empty} description="Ajuste os filtros ou atualize a lista." onRefresh={state.refresh} />
        ) : null}
      </div>
      <MonitorPageControls
        page={state.page}
        pageSize={state.pageSize}
        setPage={state.setPage}
        setPageSize={state.setPageSize}
        totalCount={state.totalCount}
        isLoading={state.isLoading}
      />
    </>
  );
}

export function CustomerNameButton({ id, name, query, onOpen }: { query: string; id: number; name: string; onOpen: (id: number) => void }) {
  return (
    <Button
      size="small"
      onClick={() => onOpen(id)}
      aria-label={`Ver detalhes de ${name || `cliente ${id}`}`}
      sx={{ p: 0, minWidth: 0, fontWeight: 600, textTransform: "none", textAlign: "left" }}
    >
      {name ? <span><SearchHighlight text={name} query={query} /></span> : `Cliente #${id}`}
    </Button>
  );
}
