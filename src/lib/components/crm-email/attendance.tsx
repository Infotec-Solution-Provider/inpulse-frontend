"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { Mail, X } from "lucide-react";
import { Composer, type Attendance } from "./composer";
import { EmailClient, emailError } from "./client";
import type { Settings } from "./types";

type AttendanceProps = Attendance & {
  open: boolean;
  onClose: () => void;
  token: string;
  instance: string;
  contextKey: string;
  title?: string;
  onSent?: () => void;
};

export function EmailAttendanceDialog(props: AttendanceProps) {
  return (
    <AttendanceSession
      key={[props.instance, props.location, props.contextKey].join(":")}
      {...props}
    />
  );
}
function AttendanceSession({
  open,
  onClose,
  token,
  instance,
  title,
  onSent,
  ...attendance
}: AttendanceProps) {
  const client = useMemo(() => new EmailClient(token, instance), [token, instance]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [settings, setSettings] = useState<Settings>();
  const [draft, setDraft] = useState(0);
  const mounted = useRef(true);
  useEffect(() => {
    let current = true;
    mounted.current = true;
    client
      .settings()
      .then((value) => {
        if (current) setSettings(value);
      })
      .catch((e) => {
        if (current) setError(emailError(e));
      });
    return () => {
      current = false;
      mounted.current = false;
    };
  }, [client]);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      if (mounted.current) setError(emailError(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  const sender = settings?.accounts.find((item) => item.active && item.scope === settings.mode);
  const issue = !sender
    ? "Configure uma conta de e-mail ativa antes de enviar."
    : settings?.smtpEnabled === false || settings?.senderSmtpEnabled === false
      ? "O envio aguarda a habilitação do SMTP."
      : null;
  return (
    <Dialog
      open={open}
      keepMounted
      fullWidth
      maxWidth="md"
      onClose={() => !busy && onClose()}
      aria-labelledby="compose-attendance-title"
    >
      <DialogTitle
        id="compose-attendance-title"
        sx={{ display: "flex", alignItems: "center", gap: 1 }}
      >
        <Mail size={19} /> {title || "Compor e-mail"}
        <IconButton
          aria-label="Voltar ao atendimento"
          sx={{ ml: "auto" }}
          onClick={onClose}
          disabled={busy}
        >
          <X size={19} />
        </IconButton>
      </DialogTitle>
      {busy && <LinearProgress />}
      <DialogContent dividers>
        <Stack gap={2}>
          {sender && (
            <Typography variant="body2" color="text.secondary">
              Remetente: {sender.fromName} &lt;{sender.fromEmail}&gt;
            </Typography>
          )}
          {settings && issue && <Alert severity="warning">{issue}</Alert>}
          {error && (
            <Alert severity="error" onClose={() => setError("")}>
              {error}
            </Alert>
          )}
          <Composer
            key={draft}
            client={client}
            busy={busy}
            run={run}
            attendance={attendance}
            senderSmtpIssue={issue}
            onCreated={() => {
              if (mounted.current) {
                setDraft(draft + 1);
                onSent?.();
                onClose();
              }
            }}
          />
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
