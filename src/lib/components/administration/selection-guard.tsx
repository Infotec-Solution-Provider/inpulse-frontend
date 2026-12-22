"use client";

import { useId, useState } from "react";
import { Button, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";

/** Guarda a mudança solicitada até o administrador autorizar a perda de marcações. */
export function useSelectionGuard(dirty: boolean, disabled: boolean) {
  const title = useId();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<() => void>();
  const close = () => setPending(undefined);

  function request(description: string, change: () => void) {
    if (disabled) return;
    if (!dirty) return change();
    setMessage(description);
    setPending(() => change);
  }

  const dialog = (
    <CrmDialog fullWidth maxWidth="xs" aria-labelledby={title} open={!!pending} onClose={close}>
      <DialogTitle id={title}>Descartar a seleção?</DialogTitle>
      <DialogContent>{message} Nenhuma operação será executada.</DialogContent>
      <DialogActions>
        <Button autoFocus onClick={close}>
          Manter seleção
        </Button>
        <Button
          variant="contained"
          disabled={disabled}
          onClick={() => {
            close();
            if (!disabled) pending?.();
          }}
        >
          Descartar e continuar
        </Button>
      </DialogActions>
    </CrmDialog>
  );
  return { request, dialog };
}
