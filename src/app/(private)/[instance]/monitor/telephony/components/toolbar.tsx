"use client";

import { Button, ToggleButton, ToggleButtonGroup, Tooltip } from "@mui/material";
import Link from "next/link";
import { useAuthContext } from "@/app/auth-context";
import { MonitorRefreshActions, UiIcon } from "@/lib/ui-system";
import type { TelephonyMonitorView } from "../types";
import type useTelephonyMonitor from "../use-telephony-monitor";
import { telephonyModes } from "./presentation";

const modes = {
  ...telephonyModes,
  dialer: { label: "Discagens", description: "Chamadas feitas pelo discador do CRM", unit: "discagens" },
};

export type TelephonyMonitorSelection = keyof typeof modes;

interface TelephonyToolbarProps {
  mode: TelephonyMonitorSelection;
  onModeChange: (mode: TelephonyMonitorSelection) => void;
  view?: TelephonyMonitorView;
  onViewChange?: (view: TelephonyMonitorView) => void;
  overdueFilter?: { active: boolean; onToggle: () => void };
  onOpenQueueConsultations?: () => void;
  state: Pick<ReturnType<typeof useTelephonyMonitor>,
    "lastUpdatedAt" | "retryAfterUntil" | "isLoading" | "isRefreshing" | "totalCount" |
    "autoRefresh" | "autoRefreshPaused" | "setAutoRefresh" | "refetch" | "summary">;
  now: number;
}

export default function TelephonyToolbar({
  mode,
  onModeChange,
  view,
  onViewChange,
  overdueFilter,
  onOpenQueueConsultations,
  state,
  now,
}: TelephonyToolbarProps) {
  const { instance } = useAuthContext();
  const elapsedMinutes = state.lastUpdatedAt
    ? Math.max(0, Math.floor((now - state.lastUpdatedAt) / 60_000))
    : 0;
  const cooldown = state.retryAfterUntil
    ? Math.max(0, Math.ceil((state.retryAfterUntil - now) / 1_000))
    : 0;
  const busy = state.isLoading || state.isRefreshing;
  const paused = !state.autoRefresh || state.autoRefreshPaused;
  const updatedAt = state.lastUpdatedAt
    ? new Date(state.lastUpdatedAt).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;
  return (
    <header className="ip-telephony-toolbar shrink-0">
      <div className="ip-page-header min-w-0">
        <div className="min-w-0">
          <h1>Monitoria de telefonia</h1>
          <p
            className="ip-telephony-metadata ip-muted mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1"
            role="status"
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${paused ? "bg-[var(--ip-warning)]" : "bg-[var(--ip-success)]"}`}
              aria-hidden="true"
            />
            <span>
              {busy
                ? "Atualizando…"
                : paused
                  ? "Atualização automática pausada"
                  : "Atualização automática ativa"}
            </span>
            {updatedAt && (
              <span title={`Última consulta às ${updatedAt}`}>
                · {updatedAt}
                {elapsedMinutes > 0 ? ` (${elapsedMinutes} min)` : ""}
              </span>
            )}
          </p>
        </div>
      </div>
      <MonitorRefreshActions
        autoRefresh={state.autoRefresh}
        busy={busy}
        retrySeconds={cooldown}
        onToggle={() => state.setAutoRefresh(!state.autoRefresh)}
        onRefresh={state.refetch}
      />
      <div className="ip-telephony-modes flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 max-w-full items-center gap-1.5 pb-0.5 max-[599px]:w-full">
          <ToggleButtonGroup
            exclusive
            value={mode}
            aria-label="Visualizar telefonia"
            size="small"
            sx={{
              "& .MuiToggleButton-root": { px: { xs: 1, sm: 1.5 }, whiteSpace: "nowrap" },
              "@media (max-width: 599px)": {
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                width: "100%",
                gap: 0.5,
                "& .MuiToggleButton-root": {
                  minHeight: 44,
                  margin: 0,
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 1,
                  whiteSpace: "normal",
                },
              },
            }}
            onChange={(_event, value: TelephonyMonitorSelection | null) => {
              if (value) onModeChange(value);
            }}
          >
            {(Object.keys(modes) as TelephonyMonitorSelection[]).map((value) => (
              <ToggleButton key={value} value={value}>
                {modes[value].label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <Tooltip describeChild title={modes[mode].description}>
            <span
              tabIndex={0}
              aria-label={modes[mode].description}
              className="ip-muted hidden shrink-0 rounded p-1 sm:inline-flex"
            >
              <UiIcon name="info" scale="metadata" />
            </span>
          </Tooltip>
        </div>
        <Button
          component={Link}
          href={`/${encodeURIComponent(instance)}/monitor/telephony/receptive`}
          prefetch={false}
          variant="outlined"
          size="small"
          sx={{ minHeight: { xs: 44, sm: 32 }, textTransform: "none" }}
        >
          Receptivo
        </Button>
        <div
          className="ip-telephony-metadata ip-muted flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1"
          aria-label="Indicadores de telefonia"
        >
          <p className="whitespace-nowrap">
            <strong className="font-semibold tabular-nums text-[var(--ip-text)]">
              {state.isLoading ? "—" : state.totalCount.toLocaleString("pt-BR")}
            </strong>{" "}
            {modes[mode].unit}
          </p>
          {(mode === "schedules" || mode === "calls") && (
            <p className="whitespace-nowrap">
              <strong className="font-semibold tabular-nums text-[var(--ip-text)]">
                {state.summary?.customerCount.toLocaleString("pt-BR") ?? "—"}
              </strong>{" "}
              clientes distintos
            </p>
          )}
          {mode === "schedules" && overdueFilter && (
            <Button
              type="button"
              size="small"
              color="inherit"
              variant={overdueFilter.active ? "outlined" : "text"}
              aria-pressed={overdueFilter.active}
              onClick={overdueFilter.onToggle}
              sx={{
                color: "var(--ip-warning)",
                fontSize: "inherit",
                minHeight: { xs: 44, sm: 28 },
                minWidth: 0,
                gap: 0.5,
                whiteSpace: "nowrap",
                textTransform: "none",
              }}
            >
              <strong className="font-semibold tabular-nums">
                {state.summary?.overdueCount?.toLocaleString("pt-BR") ?? "—"}
              </strong>
              <span>Vencidos</span>
            </Button>
          )}
          {mode === "schedules" && onOpenQueueConsultations && (
            <Button
              type="button"
              size="small"
              color="inherit"
              aria-haspopup="dialog"
              onClick={onOpenQueueConsultations}
              sx={{ minHeight: { xs: 44, sm: 28 }, textTransform: "none" }}
            >
              Histórico de consultas
            </Button>
          )}
        </div>
        {view && onViewChange && <ToggleButtonGroup
          className="ml-auto"
          sx={{ display: { xs: "none", lg: "inline-flex" } }}
          value={view}
          exclusive
          size="small"
          aria-label="Modo de visualização"
          onChange={(_event, value: TelephonyMonitorView | null) => {
            if (value) onViewChange(value);
          }}
        >
          <Tooltip title="Lista compacta" describeChild>
            <ToggleButton value="compact" aria-label="Exibir lista compacta">
              <UiIcon name="list" scale="toolbar" />
            </ToggleButton>
          </Tooltip>
          <Tooltip title="Cartões" describeChild>
            <ToggleButton value="cards" aria-label="Exibir cartões">
              <UiIcon name="cards" scale="toolbar" />
            </ToggleButton>
          </Tooltip>
        </ToggleButtonGroup>}
      </div>
    </header>
  );
}
