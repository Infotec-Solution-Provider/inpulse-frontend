"use client";

import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { Headphones } from "lucide-react";
import { useAuthContext } from "@/app/auth-context";
import { fetchRecording, getRecordingPolicy, listConversationRecordings, listRecordings, type CallRecording, type ConversationRecordingScope, type RecordingFilter, type RecordingSession } from "./call-recording-api";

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

export function useConversationRecordings(chatId: number | null, historyIds: number[]) {
  const { instance, token, user } = useAuthContext();
  const ids = historyIds.join(",");
  const scope = chatId && ids && instance && token ? JSON.stringify([instance, user?.CODIGO, chatId, ids]) : null;
  const [result, setResult] = useState<{ scope: string; token: string; byHistoryId: Map<number, CallRecording[]> } | null>(null);

  useEffect(() => {
    if (!scope || !chatId || !instance || !token) return;
    const controller = new AbortController();
    listConversationRecordings({ instance, token }, chatId, ids.split(",").map(Number), controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      const byHistoryId = new Map<number, CallRecording[]>();
      for (const row of rows) {
        const records = byHistoryId.get(row.historyId) ?? [];
        records.push(row);
        byHistoryId.set(row.historyId, records);
      }
      setResult({ scope, token, byHistoryId });
    }).catch(() => {
      if (!controller.signal.aborted) setResult(null);
    });
    return () => controller.abort();
  }, [scope, ids, chatId, instance, token]);

  return scope && result?.scope === scope && result.token === token && instance && token
    ? { session: { instance, token }, byHistoryId: result.byHistoryId }
    : null;
}

type MonitorActionProps = { session: RecordingSession } & (
  { kind: "history" | "schedule"; reference: number } | { kind: "unlinked"; reference?: never }
);
type ActionProps = MonitorActionProps | {
  kind: "conversation";
  session: RecordingSession;
  conversation: ConversationRecordingScope;
  recordings: CallRecording[];
};

export function CallRecordingAction(props: ActionProps) {
  const [open, setOpen] = useState(false);
  const unlinked = props.kind === "unlinked";
  const inConversation = props.kind === "conversation";
  return <>
    <Button size="small" onClick={() => setOpen(true)}
      className={inConversation ? "attendance-history-listen" : undefined}
      startIcon={inConversation ? <Headphones size={14} aria-hidden /> : undefined}>
      {inConversation ? "Escutar ligação" : unlinked ? "Gravações sem ficha vinculada" : "Gravações"}
    </Button>
    {open && <Dialog open onClose={() => setOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>{unlinked ? "Gravações sem ficha vinculada" : "Gravações da ligação"}</DialogTitle>
      <DialogContent>{inConversation
        ? <RecordingTracks session={props.session} recordings={props.recordings} conversation={props.conversation} />
        : <RecordingList {...props} />}
      </DialogContent>
      <DialogActions><Button onClick={() => setOpen(false)}>Fechar</Button></DialogActions>
    </Dialog>}
  </>;
}

function RecordingList({ session: { token, instance }, kind, reference }: MonitorActionProps) {
  const [result, setResult] = useState<CallRecording[] | null>(null);
  const [error, setError] = useState(false);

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
  return <RecordingTracks session={{ token, instance }} recordings={result} />;
}

function RecordingTracks({ session, recordings, conversation }: {
  session: RecordingSession;
  recordings: CallRecording[];
  conversation?: ConversationRecordingScope;
}) {
  const [selected, setSelected] = useState<string | null>(
    conversation && recordings.length === 1 ? recordings[0]!.id : null,
  );
  return <Stack spacing={1}>
    {recordings.map(record => <Box key={record.id} sx={{ borderBottom: 1, borderColor: "divider", py: 1 }}>
      <Typography variant="body2">
        {record.direction === "incoming" ? "Recebida" : "Realizada"} · {new Date(record.answeredAt).toLocaleString("pt-BR")}
      </Typography>
      {(record.operatorId || record.extension || record.number) && <Typography variant="body2">
        {[record.operatorId && `Operador #${record.operatorId}`, record.extension && `Ramal ${record.extension}`, record.number]
          .filter(Boolean).join(" · ")}
      </Typography>}
      {selected === record.id
        ? <RecordingPlayer key={record.id} {...session} id={record.id} conversation={conversation} />
        : <Button size="small" onClick={() => setSelected(record.id)}>Carregar áudio</Button>}
    </Box>)}
  </Stack>;
}

function RecordingPlayer({ token, instance, id, conversation }: RecordingSession & { id: string; conversation?: ConversationRecordingScope }) {
  const [source, setSource] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const chatId = conversation?.chatId;
  const historyId = conversation?.historyId;
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    setSource(null);
    setError(false);
    fetchRecording({ token, instance }, id, controller.signal, chatId && historyId ? { chatId, historyId } : undefined).then(blob => {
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
  }, [token, instance, id, chatId, historyId]);

  if (error) return <Alert severity="error">Não foi possível reproduzir esta gravação.</Alert>;
  if (!source) return <CircularProgress size={18} aria-label="Carregando áudio" />;
  return <audio aria-label="Gravação da chamada" controls controlsList="nodownload" preload="metadata" src={source} onError={() => setError(true)} />;
}
