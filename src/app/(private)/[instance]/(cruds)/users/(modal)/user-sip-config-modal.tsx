"use client";

import { Button, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { useState } from "react";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import CrmUserSipPanel from "@/lib/components/crm-user-sip-panel";

export default function UserSipConfigModal({ open, userId, userName, token, instance, onClose }: {
  open: boolean;
  userId: number;
  userName: string;
  token?: string;
  instance: string;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const close = () => {
    if (busy || (dirty && !window.confirm("Descartar as alterações da conta SIP?"))) return;
    onClose();
  };
  if (!token) return null;
  return (
    <CrmDialog open={open} fullWidth maxWidth="md" onClose={close} aria-labelledby="user-sip-title">
      <DialogTitle id="user-sip-title">Configuração SIP de {userName}</DialogTitle>
      <DialogContent>
        <CrmUserSipPanel userId={userId} context={{ token, instance }}
          onDirtyChange={setDirty} onSavingChange={setBusy} />
      </DialogContent>
      <DialogActions><Button onClick={close} disabled={busy}>Fechar</Button></DialogActions>
    </CrmDialog>
  );
}
