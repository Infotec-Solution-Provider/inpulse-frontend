"use client";

import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Slider, Stack, Tooltip, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { AudioLines, Pause, Play } from "lucide-react";
import { useAuthContext } from "@/app/auth-context";
import { fetchRecording, getRecordingPolicy, listHistoryRecordings, listRecordings, type CallRecording, type ConversationRecordingScope, type RecordingFilter, type RecordingSession } from "./call-recording-api";
import "./telephony-panel.css";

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
  const { instance, token } = useAuthContext();
  return useHistoryRecordings(chatId && instance && token ? { instance, token } : null, historyIds, chatId ?? undefined);
}

export function useHistoryRecordings(session: RecordingSession | null, historyIds: number[], chatId?: number) {
  const instance = session?.instance;
  const token = session?.token;
  const ids = [...new Set(historyIds.filter(id => Number.isSafeInteger(id) && id > 0 && id <= 2147483647))].join(",");
  const scope = ids && instance && token ? JSON.stringify([instance, chatId, ids]) : null;
  const [result, setResult] = useState<{ scope: string; token: string; byHistoryId: Map<number, CallRecording[]> } | null>(null);

  useEffect(() => {
    if (!scope || !instance || !token) return;
    const controller = new AbortController();
    listHistoryRecordings({ instance, token }, ids.split(",").map(Number), controller.signal, chatId).then(rows => {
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

type MonitorActionProps = { session: RecordingSession; iconOnly?: boolean } & (
  { kind: "history" | "schedule"; reference: number } | { kind: "unlinked"; reference?: never }
);
export function HistoryRecordingPlayer({ session, conversation, recordings }: {
  session: RecordingSession;
  conversation?: ConversationRecordingScope;
  recordings: CallRecording[];
}) {
  return <div className="call-recordings">
    {recordings.map((recording, index) => (
      <RecordingTrack key={recording.id} load={(signal) => fetchRecording(session, recording.id, signal, conversation)}
        label={recordings.length === 1 ? "ligação" : `gravação ${index + 1}`} />
    ))}
  </div>;
}

function audioTime(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function RecordingTrack({ load, label, expectedDuration, onPlaybackStarted }: {
  load: (signal: AbortSignal) => Promise<Blob>;
  label: string;
  expectedDuration?: number;
  onPlaybackStarted?: (audio: HTMLAudioElement) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const source = useRef<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const displayedDuration = duration || (source.current ? expectedDuration ?? 0 : 0);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      pending.current?.abort();
      audio?.pause();
      if (source.current) URL.revokeObjectURL(source.current);
    };
  }, []);

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio || pending.current) return;
    if (!audio.paused) { audio.pause(); return; }

    const request = new AbortController();
    pending.current = request;
    setLoading(true);
    setError(false);
    try {
      if (!source.current || audio.error) {
        const blob = await load(request.signal);
        if (request.signal.aborted) return;
        if (source.current) URL.revokeObjectURL(source.current);
        source.current = URL.createObjectURL(blob);
        audio.src = source.current;
      }
      await audio.play();
    } catch {
      if (!request.signal.aborted) setError(true);
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setLoading(false);
    }
  }

  return <div className="call-recording">
    <button type="button" className="call-recording-toggle"
      aria-label={loading ? `Carregando ${label}` : playing ? `Pausar ${label}` : `Escutar ${label}`}
      disabled={loading} onClick={togglePlayback}>
      {loading ? <CircularProgress size={15} color="inherit" aria-hidden /> : playing
        ? <Pause size={15} fill="currentColor" aria-hidden /> : <Play size={15} fill="currentColor" aria-hidden />}
    </button>
    <div className="call-recording-progress">
      <Slider className="call-recording-seek" size="small" aria-label={`Progresso da ${label}`}
        getAriaValueText={audioTime} max={displayedDuration || 1} value={Math.min(elapsed, displayedDuration)} step={0.1}
        disabled={displayedDuration === 0 || error} onChange={(_, value) => {
          if (typeof value !== "number" || !audioRef.current) return;
          audioRef.current.currentTime = value;
          setElapsed(value);
        }} />
      <span className="call-recording-time">{audioTime(elapsed)}{displayedDuration > 0 ? ` / ${audioTime(displayedDuration)}` : ""}</span>
    </div>
    {error && <p role="status" className="call-recording-error">Áudio indisponível. Tente novamente.</p>}
    <audio hidden ref={audioRef} aria-label="Gravação da chamada" preload="none"
      onDurationChange={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
      onTimeUpdate={event => setElapsed(event.currentTarget.currentTime)}
      onPlay={(event) => {
        setPlaying(true);
        setError(false);
        onPlaybackStarted?.(event.currentTarget);
      }} onPause={() => setPlaying(false)}
      onEnded={event => { event.currentTarget.currentTime = 0; setElapsed(0); setPlaying(false); }}
      onError={() => { setError(true); setPlaying(false); }} />
  </div>;
}

export function CallRecordingAction(props: MonitorActionProps) {
  const [open, setOpen] = useState(false);
  const unlinked = props.kind === "unlinked";
  return <>
    {props.iconOnly ? <Tooltip title={unlinked ? "Gravações sem ficha vinculada" : "Gravações"}>
      <IconButton size="small" aria-label={unlinked ? "Gravações sem ficha vinculada" : "Gravações"} aria-haspopup="dialog" onClick={() => setOpen(true)}
        sx={{ width: { xs: 44, sm: 32 }, height: { xs: 44, sm: 32 } }}>
        <AudioLines size={20} aria-hidden />
      </IconButton>
    </Tooltip> : <Button size="small" onClick={() => setOpen(true)}>
      {unlinked ? "Gravações sem ficha vinculada" : "Gravações"}
    </Button>}
    {open && <Dialog open onClose={() => setOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>{unlinked ? "Gravações sem ficha vinculada" : "Gravações da ligação"}</DialogTitle>
      <DialogContent><RecordingList {...props} /></DialogContent>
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

function RecordingTracks({ session, recordings }: {
  session: RecordingSession;
  recordings: CallRecording[];
}) {
  const [selected, setSelected] = useState<string | null>(null);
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
        ? <RecordingPlayer key={record.id} {...session} id={record.id} />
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
