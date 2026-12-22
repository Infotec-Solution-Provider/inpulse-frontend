"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "react-toastify";
import {
  Alert,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import authService from "@/lib/services/auth.service";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { accessFailureMessage } from "@/lib/auth-session";

export default function ChangeMyPasswordDialog({ onClose }: { onClose: () => void }) {
  const { token, instance, canChangePassword, impersonating, signOut } = useAuthContext();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (!token || !canChangePassword || impersonating) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    const confirmPassword = String(data.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setError("As senhas não coincidem. Confira a confirmação da nova senha.");
      form.querySelector<HTMLInputElement>("[name=confirmPassword]")?.focus();
      return;
    }
    setError("");
    setSaving(true);
    try {
      await authService.changePassword(
        { token, instance },
        { currentPassword, newPassword, confirmPassword },
      );
      form.reset();
      toast.dismiss("crm-access-interrupted");
      toast.success("Senha alterada. Entre novamente com a nova senha.");
      // Session revocation may arrive over the socket before the HTTP response.
      if (mounted.current) await signOut();
    } catch (failure) {
      const response =
        failure instanceof Error
          ? (failure.cause as { response?: { status: number } } | undefined)?.response
          : undefined;
      const message =
        response && [400, 403, 409, 429].includes(response.status) && failure instanceof Error
          ? failure.message
          : "Não foi possível confirmar a alteração. Confira sua conexão e entre novamente.";
      setError(accessFailureMessage(failure) ?? message);
      setSaving(false);
    }
  }

  return (
    <CrmDialog
      open
      fullWidth
      maxWidth="xs"
      aria-labelledby="change-password-title"
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form onSubmit={submit}>
        <DialogTitle id="change-password-title">Alterar minha senha</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Após salvar, entre novamente com a nova senha.
            </Typography>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              autoFocus
              required
              label="Senha atual"
              type="password"
              name="currentPassword"
              autoComplete="current-password"
              disabled={saving}
            />
            <TextField
              required
              label="Nova senha"
              type="password"
              name="newPassword"
              autoComplete="new-password"
              disabled={saving}
            />
            <TextField
              required
              label="Confirmar nova senha"
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              disabled={saving}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving} variant="contained">
            {saving ? "Salvando…" : "Alterar senha"}
          </Button>
        </DialogActions>
      </form>
    </CrmDialog>
  );
}
