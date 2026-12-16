"use client";

import { useContext, useEffect } from "react";
import { createPortal } from "react-dom";
import { Alert, Button, IconButton, Tooltip } from "@mui/material";
import { TelephonyHeaderHost } from "./header-host";
import { useTelephony } from "./telephony-provider";
import { callPhaseLabels } from "./types";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import "./telephony-panel.css";
import { PhoneSettings } from "./phone-settings";
import { TransferControls } from "./transfer-controls";
import { CallRecoveryControls } from "./operator-controls";
import { OperatorDashboardDialog } from "./operator-dashboard";
import { PhoneDialpad } from "./phone-dialpad";

/** The attendance area hosts phone controls in its own layout. */
export function TelephonyPanelSlot({ className }: { className?: string }) {
  const { enabled, hostPanel } = useTelephony();
  useEffect(() => hostPanel(), [hostPanel]);
  return enabled ? (
    <div className={className}>
      <TelephonyPanel />
    </div>
  ) : null;
}

export function TelephonyPanel({ placement = "sidebar" }: { placement?: "sidebar" | "floating" }) {
  const phone = useTelephony();
  const headerHost = useContext(TelephonyHeaderHost);
  const { state, busy } = phone;
  const labels = {
    disconnected: "Desconectado",
    connecting: "Conectando",
    ready: "Ramal conectado",
    error: "Sem conexão",
  };
  const position =
    placement === "floating"
      ? "fixed right-4 top-20 z-[1250] max-h-[calc(100dvh-14rem)] w-[330px] max-w-[calc(100vw-2rem)] shadow-xl"
      : "w-full min-w-0 shadow-sm";
  const statusLabel = busy ? (state.held ? "Em espera" : callPhaseLabels[state.phase]) : labels[state.connection];
  const connectionAction = state.connection === "ready" ? "Desconectar" : "Conectar telefonia";
  const connectionHint = state.extension ? `${statusLabel} · ${state.extension}` : statusLabel;
  const controlsVisible = !!(
    busy ||
    (state.connection === "ready" && state.phase !== "idle") ||
    (phone.operatorState?.enabled && phone.operatorState.activeCallId && !busy) ||
    state.error ||
    phone.syncError ||
    phone.audioBlocked
  );
  const header = (
    <>
      <Tooltip describeChild title={`${connectionAction} · ${connectionHint}`}>
        <span className="ip-phone-connection">
          <IconButton
            size="small"
            className="ip-icon-action"
            data-action-tone={state.connection === "ready" ? "danger" : "success"}
            aria-label={connectionAction}
            disabled={busy || state.connection === "connecting"}
            onClick={() => {
              if (state.connection === "ready") phone.disconnect();
              else {
                headerHost?.reveal();
                void phone.connect();
              }
            }}
          >
            <ActionIcon name={state.connection === "ready" ? "plugs-connected" : "plugs"} />
          </IconButton>
          <span
            role="status"
            aria-label={statusLabel}
            className={`ip-phone-status ip-phone-status--${state.connection}${busy ? " ip-phone-status--busy" : ""}`}
          />
        </span>
      </Tooltip>
      <PhoneDialpad onDialed={headerHost?.reveal} />
      {placement === "sidebar" && phone.operatorState?.enabled && (
        <OperatorDashboardDialog metrics={phone.metrics} state={phone.operatorState} phone={state} />
      )}
      <PhoneSettings />
    </>
  );
  return (
    <section
      aria-label="Telefone web"
      data-header-host={!!headerHost}
      data-controls-visible={controlsVisible}
      className={`ip-attendance-phone ip-attendance-phone--${placement} ${position} flex flex-col overflow-hidden rounded-md border border-slate-300 bg-white p-3 text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100`}
    >
      {headerHost ? (
        headerHost.element && createPortal(header, headerHost.element)
      ) : (
        <div className="ip-attendance-phone-heading flex shrink-0 items-center gap-2">
          <span className="mr-auto text-sm font-semibold">Telefonia</span>
          {header}
        </div>
      )}
      {controlsVisible && (
        <div className="ip-attendance-phone-controls mt-3 max-h-[min(18rem,35dvh)] min-h-0 space-y-3 overflow-y-auto">
          {state.error && <Alert severity="error">{state.error}</Alert>}
          {phone.audioBlocked && (
            <Button
              size="small"
              variant="contained"
              className="ip-action-solid"
              data-action-tone="edit"
              startIcon={<ActionIcon name="speaker-high" />}
              onClick={phone.playAudio}
            >
              Ativar áudio da ligação
            </Button>
          )}
          {busy ? (
            <>
              <p className="text-sm">
                <strong>{state.number}</strong><br />
                {state.dialedNumber && <span>Número discado: {state.dialedNumber}<br /></span>}
                {statusLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {state.phase === "incoming" && (
                  <Button
                    variant="contained"
                    color="success"
                    className="ip-action-solid"
                    data-action-tone="success"
                    startIcon={<ActionIcon name="phone-incoming" />}
                    onClick={() => void phone.answer()}
                  >
                    {phone.operatorState?.state === "paused" ? "Retomar e atender" : "Atender"}
                  </Button>
                )}
                <Button
                  variant="contained"
                  color="error"
                  className="ip-action-solid"
                  data-action-tone="danger"
                  startIcon={<ActionIcon name="phone-disconnect" />}
                  disabled={phone.releaseWaitSeconds > 0}
                  onClick={phone.hangup}
                >
                  {state.phase === "incoming" ? "Recusar" : phone.releaseWaitSeconds > 0 ? `Desligar em ${phone.releaseWaitSeconds} s` : "Desligar"}
                </Button>
                {state.phase === "active" && (
                  <Button
                    variant="outlined"
                    className="ip-action-secondary"
                    data-action-tone="edit"
                    startIcon={<ActionIcon name={state.muted ? "microphone-slash" : "microphone"} />}
                    onClick={phone.toggleMute}
                    aria-pressed={state.muted}
                  >
                    {state.muted ? "Ativar microfone" : "Mudo"}
                  </Button>
                )}
                {state.phase === "active" && (state.held || state.holdPending) && (
                  <Button
                    size="small"
                    variant="outlined"
                    className="ip-action-secondary"
                    data-action-tone="edit"
                    startIcon={<ActionIcon name="play" />}
                    disabled={state.holdPending}
                    onClick={phone.toggleHold}
                  >
                    {state.holdPending ? "Aguarde…" : "Retomar ligação"}
                  </Button>
                )}
              </div>
              {state.phase === "active" && <TransferControls />}
              {state.phase === "active" && (
                <div className="grid grid-cols-3 gap-1" aria-label="Teclado da ligação">
                  {"123456789*0#".split("").map((tone) => (
                    <Button key={tone} variant="outlined" onClick={() => phone.sendTone(tone)}>
                      {tone}
                    </Button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              {state.phase !== "idle" && (
                <p className="text-xs text-slate-500">
                  {callPhaseLabels[state.phase]} · {state.number}
                  {state.dialedNumber && <span> · Número discado: {state.dialedNumber}</span>}
                </p>
              )}
            </>
          )}
          <CallRecoveryControls />
        </div>
      )}
    </section>
  );
}
