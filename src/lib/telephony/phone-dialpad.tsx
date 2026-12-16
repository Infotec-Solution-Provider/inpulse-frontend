"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Alert, Button, Dialog, DialogContent, IconButton, TextField, Tooltip } from "@mui/material";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { TelephonyDialogTitle } from "./dialog-title";
import { useTelephony } from "./telephony-provider";

const keys = [
  ["1", ""], ["2", "ABC"], ["3", "DEF"],
  ["4", "GHI"], ["5", "JKL"], ["6", "MNO"],
  ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"],
  ["*", ""], ["0", ""], ["#", ""],
] as const;
const maxInputLength = 64;

export function PhoneDialpad({ onDialed }: { onDialed?: () => void }) {
  const phone = useTelephony();
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dialing, setDialing] = useState(false);
  const inFlight = useRef(false);
  const titleId = useId();

  const incoming = phone.state.phase === "incoming";
  const available = phone.state.connection === "ready";
  const paused = phone.operatorState?.enabled && phone.operatorState.state !== "available";
  const notice = !available ? "Conecte o ramal para ligar."
    : paused ? "Retome o atendimento para ligar."
    : phone.busy && !dialing ? "Já existe uma ligação em andamento." : null;

  useEffect(() => {
    if (incoming || (phone.busy && !inFlight.current)) setOpen(false);
  }, [incoming, phone.busy]);

  function changeNumber(value: string) {
    setNumber(value.slice(0, maxInputLength));
    setError(null);
  }

  async function dial() {
    if (!number.trim() || notice || phone.busy || inFlight.current) return;
    inFlight.current = true;
    setDialing(true);
    setError(null);
    try {
      await phone.dial(number);
      setNumber("");
      setOpen(false);
      onDialed?.();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível iniciar a ligação.");
    } finally {
      inFlight.current = false;
      setDialing(false);
    }
  }

  return (
    <>
      <Tooltip title="Abrir discador">
        <span>
          <IconButton
            size="small"
            className="ip-icon-action"
            data-action-tone="info"
            aria-label="Abrir discador"
            aria-haspopup="dialog"
            disabled={phone.busy || dialing}
            onClick={() => setOpen(true)}
          >
            <ActionIcon name="phone-keypad" scale="toolbar" />
          </IconButton>
        </span>
      </Tooltip>
      <Dialog
        open={open && !incoming}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="xs"
        slotProps={{ paper: { sx: { maxWidth: 360, m: 1.5, width: "calc(100% - 24px)" } } }}
      >
        <TelephonyDialogTitle id={titleId} onClose={() => setOpen(false)}>Discador</TelephonyDialogTitle>
        <DialogContent sx={{ pt: 0, px: { xs: 2, sm: 3 } }}>
          <form
            className="ip-phone-dialpad"
            onSubmit={(event) => {
              event.preventDefault();
              void dial();
            }}
          >
            <TextField
              autoFocus
              fullWidth
              label="Telefone ou ramal"
              value={number}
              disabled={dialing}
              onChange={(event) => changeNumber(event.target.value)}
              slotProps={{ htmlInput: { type: "tel", inputMode: "none", autoComplete: "off", maxLength: maxInputLength } }}
              sx={{ "& input": { textAlign: "center", fontSize: "1.375rem", fontVariantNumeric: "tabular-nums" } }}
            />
            <div className="ip-phone-dialpad-edit">
              <Tooltip title="Adicionar prefixo internacional (+)">
                <span>
                  <IconButton
                    className="ip-icon-action"
                    data-action-tone="edit"
                    aria-label="Adicionar prefixo internacional"
                    disabled={dialing || number.includes("+") || number.length >= maxInputLength}
                    onClick={() => changeNumber("+" + number)}
                  >
                    <ActionIcon name="plus-circle" />
                  </IconButton>
                </span>
              </Tooltip>
              <div>
                <Tooltip title="Apagar último dígito">
                  <span>
                    <IconButton
                      className="ip-icon-action"
                      data-action-tone="edit"
                      aria-label="Apagar último dígito"
                      disabled={!number || dialing}
                      onClick={() => changeNumber(number.slice(0, -1))}
                    >
                      <ActionIcon name="backspace" />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title="Limpar número">
                  <span>
                    <IconButton
                      className="ip-icon-action"
                      data-action-tone="danger"
                      aria-label="Limpar número"
                      disabled={!number || dialing}
                      onClick={() => changeNumber("")}
                    >
                      <ActionIcon name="x-circle" />
                    </IconButton>
                  </span>
                </Tooltip>
              </div>
            </div>
            <div className="ip-phone-dialpad-grid" role="group" aria-label="Teclado numérico">
              {keys.map(([digit, letters]) => (
                <Button
                  key={digit}
                  type="button"
                  variant="outlined"
                  color="inherit"
                  aria-label={digit}
                  disabled={dialing || number.length >= maxInputLength}
                  onClick={() => changeNumber(number + digit)}
                >
                  {digit}
                  {letters && <small aria-hidden="true">{letters}</small>}
                </Button>
              ))}
            </div>
            {error && <Alert severity="error">{error}</Alert>}
            {notice && <p className="ip-phone-dialpad-status" role="status">{notice}</p>}
            <Button
              type="submit"
              fullWidth
              variant="contained"
              color="success"
              className="ip-action-solid"
              data-action-tone="success"
              startIcon={<ActionIcon name="phone-outgoing" />}
              disabled={!number.trim() || !!notice || dialing}
            >
              {dialing ? "Ligando…" : "Ligar"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
