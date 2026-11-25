"use client";

import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useAuthContext } from "@/app/auth-context";
import { fetchRecording, getRecordingPolicy, listRecordings, type CallRecording, type RecordingFilter, type RecordingSession } from "./call-recording-api";

export function useRecordingAdminSession(): RecordingSession | null {
  const { token, instance, user } = useAuthContext();
  const identity = user?.NIVEL === "ADMIN" && instance && token ? `${instance}:${user.CODIGO}` : null;
  const [allowedIdentity, setAllowedIdentity] = useState<string | null>(null);

  useEffect(() => {
    if (!identity || !instance || !token) return;
    const controller = new AbortController();
    getRecordingPolicy({ instance, token }, controller.signal).then(policy => {
      if (!controller.signal.aborted) setAllowedIdentity(policy.enabled ? identity : null);
    }).catch(() => {
      if (!controller.signal.aborted) setAllowedIdentity(null);
    });
    return () => controller.abort();
  }, [identity, instance, token]);

  return identity && identity === allowedIdentity && instance && token ? { instance, token } : null;
}

type ActionProps = { session: RecordingSession } & (
  { kind: "history" | "schedule"; reference: number } | { kind: "unlinked"; reference?: never }
);

export function CallRecordingAction(props: ActionProps) {
  const [open, setOpen] = useState(false);
  const unlinked = props.kind === "unlinked";
  return <>
    <Button size="small" onClick={() => setOpen(true)}>
      {unlinked ? "Gravações sem ficha vinculada" : "Gravações"}
    </Button>
    {open && <Dialog open onClose={() => setOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>{unlinked ? "Gravações sem ficha vinculada" : "Gravações da ligação"}</DialogTitle>
      <DialogContent><RecordingList {...props} /></DialogContent>
      <DialogActions><Button onClick={() => setOpen(false)}>Fechar</Button></DialogActions>
    </Dialog>}
  </>;
}

function RecordingList({ session: { token, instance }, kind, reference }: ActionProps) {
  const [result, setResult] = useState<CallRecording[] | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const filter: RecordingFilter = kind === "unlinked" ? { unlinked: true } :
      kind === "history" ? { historyId: reference } : { scheduleId: reference };
    listRecordings({ token, instance }, filter, controller.signal).then(rows => {
      if (!controller.signal.aborted) { setResult(rows); setError(false); }
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [kind, reference, instance, token]);

  if (error) return <Alert severity="error">Não foi possível carregar as gravações.</Alert>;
  if (!result) return <CircularProgress size={22} aria-label="Consultando gravações" />;
  if (!result.length) return <Typography>Nenhuma gravação disponível.</Typography>;

  return <Stack spacing={1}>
    {result.map(record => <Box key={record.id} sx={{ borderBottom: 1, borderColor: "divider", py: 1 }}>
      <Typography variant="body2">
        {record.direction === "incoming" ? "Recebida" : "Realizada"} · {new Date(record.answeredAt).toLocaleString("pt-BR")}
      </Typography>
      {(record.operatorId || record.extension || record.number) && <Typography variant="body2">
        {[record.operatorId && `Operador #${record.operatorId}`, record.extension && `Ramal ${record.extension}`, record.number]
          .filter(Boolean).join(" · ")}
      </Typography>}
      {selected === record.id
        ? <RecordingPlayer key={record.id} token={token} instance={instance} id={record.id} />
        : <Button size="small" onClick={() => setSelected(record.id)}>Carregar áudio</Button>}
    </Box>)}
  </Stack>;
}

function RecordingPlayer({ token, instance, id }: RecordingSession & { id: string }) {
  const [source, setSource] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    setSource(null);
    setError(false);
    fetchRecording({ token, instance }, id, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setSource(url);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [token, instance, id]);

  if (error) return <Alert severity="error">Não foi possível reproduzir esta gravação.</Alert>;
  if (!source) return <CircularProgress size={18} aria-label="Carregando áudio" />;
  return <audio aria-label="Gravação da chamada" controls controlsList="nodownload" preload="metadata" src={source} onError={() => setError(true)} />;
}
