"use client";

import { Alert, Button, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { isAxiosError, type AxiosInstance } from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { skipAuthInterceptors } from "@/lib/auth-session";
import { defaultAudioPreferences, type AudioPreferences } from "@/lib/telephony/audio-preferences";
import { resumePhoneTone, startPhoneTone } from "@/lib/telephony/phone-tone";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import {
  canPlaceVideoCall, canPlaceVoiceCall, openCallMedia, prepareCallDevices, releaseCallDevices,
  type BrowserCallMedia, type CallDevices,
} from "@/lib/whatsapp-calling/browser-media";
import { refreshWhatsAppCallHistory, whatsappRecordingPath } from "@/lib/whatsapp-calling/call-history";
import type { IncomingCallOffer } from "@/lib/whatsapp-calling/incoming-calls";

interface WhatsAppCall {
  id: string;
  direction: "INCOMING" | "OUTGOING";
  video: boolean;
  state: "initiating" | "ringing" | "incoming_ringing" | "connecting" | "active" | "on_hold" | "ended";
  connectedAt?: string | null;
  isOwner: boolean;
}

interface CallActionResult {
  call?: WhatsAppCall;
  recordingEnabled?: boolean;
}

interface CallsSnapshot {
  available: boolean;
  canVideo?: boolean;
  ready?: boolean;
  globalIncoming?: boolean;
  calls: WhatsAppCall[];
  media: Array<{ sequence: number; callId: string; message: string }>;
  cursor: number;
}

interface CallRuntime {
  id: string;
  devices: CallDevices;
  media: BrowserCallMedia | null;
  cursor: number;
  connected: boolean;
  recordingEnabled: boolean;
  recordingStarted: boolean;
}

interface LocalCapture {
  stream: MediaStream;
  microphone: boolean | null;
  camera: boolean | null;
}

function readLocalCapture(stream: MediaStream): LocalCapture {
  return {
    stream,
    microphone: stream.getAudioTracks().find(track => track.readyState === "live")?.enabled ?? null,
    camera: stream.getVideoTracks().find(track => track.readyState === "live")?.enabled ?? null,
  };
}

const UNAVAILABLE_POLL_DELAY = 20_000;

const stateLabels: Record<WhatsAppCall["state"], string> = {
  initiating: "Iniciando", ringing: "Chamando", incoming_ringing: "Chamada recebida",
  connecting: "Conectando", active: "Em chamada", on_hold: "Em espera", ended: "Encerrada",
};

let tabId: string | undefined;

function tabHeader(token: string) {
  tabId ||= crypto.randomUUID();
  return { Authorization: `Bearer ${token}`, "X-WhatsApp-Call-Tab": tabId };
}

function callRequestError(error: unknown) {
  if (isAxiosError(error)) return error;
  return error instanceof Error && isAxiosError(error.cause) ? error.cause : null;
}

function actionError(error: unknown): string {
  if (error instanceof DOMException && error.name === "NotAllowedError") return "Permita o acesso ao microfone e, para vídeo, à câmera.";
  if (error instanceof DOMException && error.name === "NotFoundError") return "O navegador não encontrou o microfone ou a câmera.";
  const status = callRequestError(error)?.response?.status;
  if (status === 409) return "A chamada mudou de estado. Aguarde a atualização e tente novamente.";
  if (status === 403) return "Esta chamada não está disponível para o seu atendimento.";
  return "Não foi possível concluir a ação da chamada.";
}

export default function WhatsAppCallPanel({
  api, token, chatId, name, restrictedReason = null, audioPreferences = defaultAudioPreferences,
  globalIncoming = false, incomingOffer, onIncomingComplete,
}: {
  api: AxiosInstance;
  token: string | null;
  chatId: number;
  name: string;
  restrictedReason?: string | null;
  audioPreferences?: AudioPreferences;
  globalIncoming?: boolean;
  incomingOffer?: IncomingCallOffer;
  onIncomingComplete?: () => void;
}) {
  const path = `/api/whatsapp/chats/${chatId}/calls`;
  const [snapshot, setSnapshot] = useState<CallsSnapshot | null>(null);
  const [open, setOpen] = useState(false);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [accessLost, setAccessLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [waitingForStatus, setWaitingForStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capture, setCapture] = useState<LocalCapture | null>(null);
  const [recording, setRecording] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const toneOutput = useRef<HTMLAudioElement>(null);
  const refreshStatus = useRef<(() => void) | null>(null);
  const active = useRef(false);
  const running = useRef(false);
  const snapshotEpoch = useRef(0);
  const runtime = useRef<CallRuntime | null>(null);
  const seenIncoming = useRef<string | null>(null);
  const remoteCanvas = useRef<HTMLCanvasElement | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const secureTab = typeof window !== "undefined" && window.isSecureContext && typeof window.crypto?.randomUUID === "function";
  const canCheckCalls = secureTab && !!token && !restrictedReason;
  const offeredCallId = incomingOffer?.id;
  const incomingClientId = incomingOffer?.clientId;
  const usesGlobalIncoming = useRef(globalIncoming);
  usesGlobalIncoming.current = globalIncoming;

  const post = useCallback(async (suffix: string, body?: { video: boolean } | { event: string }) => {
    const auth = tokenRef.current;
    if (!auth) throw new Error("Sessão indisponível para chamadas.");
    const { data } = await api.post<CallActionResult>(`${path}/${suffix}`, body, {
      params: offeredCallId ? { incomingCallId: offeredCallId, incomingClientId } : undefined,
      headers: tabHeader(auth), timeout: 38_000,
    });
    return data;
  }, [api, path, offeredCallId, incomingClientId]);

  const startRecording = useCallback((local: CallRuntime) => {
    if (!local.recordingEnabled || !local.connected || !local.media || local.recordingStarted) return;
    local.recordingStarted = true;
    try {
      local.media.startRecording();
      setRecording(true);
    } catch {
      toast.warn("O navegador não conseguiu iniciar a gravação da chamada.");
    }
  }, []);

  const closeMedia = useCallback((end = false) => {
    const local = runtime.current;
    runtime.current = null;
    if (!local) return;
    if (active.current) {
      setCapture(null);
      setRecording(false);
    }
    local.devices.stream.getTracks().forEach(track => track.stop());
    void (async () => {
      try {
        let audio: Blob | null | undefined;
        try {
          audio = await local.media?.stop();
        } finally {
          await releaseCallDevices(local.devices);
        }
        if (!audio?.size) return;
        const recordedAudio = audio;
        const upload = () => {
          const auth = tokenRef.current;
          if (!auth) throw new Error("Sessão indisponível para gravar a chamada.");
          return api.post(whatsappRecordingPath(chatId, local.id), recordedAudio, {
            ...skipAuthInterceptors(),
            headers: { ...tabHeader(auth), "Content-Type": recordedAudio.type }, timeout: 60_000,
          });
        };
        try {
          await upload();
        } catch (error) {
          const failure = callRequestError(error);
          const status = failure?.response?.status;
          if (!failure || (status && status < 500 && status !== 429)) throw error;
          // A response can be lost after the server has stored the file. The upload is idempotent.
          await upload();
        }
      } catch {
        if (local.recordingStarted) toast.error("Não foi possível salvar a gravação da chamada de WhatsApp.");
      } finally {
        refreshWhatsAppCallHistory(chatId);
      }
    })();
    if (end) {
      void post(`${encodeURIComponent(local.id)}/end`).then(() => refreshWhatsAppCallHistory(chatId)).catch(() => undefined);
    }
  }, [api, chatId, post]);

  useEffect(() => {
    setSnapshot(null);
    setSnapshotError(null);
    setAccessLost(false);
    setWaitingForStatus(false);
    setCapture(null);
    setRecording(false);
    if (!canCheckCalls) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    let lastResponse = Date.now();
    active.current = true;

    const poll = async () => {
      const auth = tokenRef.current;
      if (!auth || inFlight || controller.signal.aborted) return;
      clearTimeout(timer);
      inFlight = true;
      let delay = runtime.current ? 350 : 2_000;
      const previous = runtime.current;
      const epoch = snapshotEpoch.current;
      try {
        const { data } = await api.get<CallsSnapshot>(path, {
          params: { after: previous?.cursor ?? 0, incomingCallId: offeredCallId, incomingClientId },
          signal: controller.signal, headers: tabHeader(auth), timeout: 8_500,
        });
        if (controller.signal.aborted || epoch !== snapshotEpoch.current) return;
        lastResponse = Date.now();
        setSnapshot(data);
        setSnapshotError(null);
        setAccessLost(false);
        setWaitingForStatus(false);
        if (!data.available) {
          closeMedia(true);
          delay = UNAVAILABLE_POLL_DELAY;
          return;
        }
        const incoming = offeredCallId || !data.globalIncoming || !usesGlobalIncoming.current
          ? data.calls.find(call => (!offeredCallId || call.id === offeredCallId) &&
            call.direction === "INCOMING" && call.state === "incoming_ringing" && !runtime.current)
          : undefined;
        if (incoming && incoming.id !== seenIncoming.current) {
          seenIncoming.current = incoming.id;
          setOpen(true);
        }
        if (previous && runtime.current === previous) {
          const call = data.calls.find(call => call.id === previous.id);
          if (!call || call.state === "ended" || !call.isOwner) {
            closeMedia();
            return;
          }
          previous.connected ||= Boolean(call.connectedAt) || call.state === "active";
          startRecording(previous);
          if (previous.media) {
            for (const entry of [...data.media].sort((a, b) => a.sequence - b.sequence)) {
              if (runtime.current !== previous || controller.signal.aborted) return;
              if (entry.callId === previous.id && entry.sequence > previous.cursor) await previous.media.receive(entry.message);
            }
            previous.cursor = Math.max(previous.cursor, data.cursor);
          }
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const status = callRequestError(error)?.response?.status;
        if (status === 401 || status === 403 || status === 404) {
          closeMedia(true);
          setAccessLost(true);
          setSnapshot(null);
          setSnapshotError("Chamadas indisponíveis para este atendimento.");
          delay = UNAVAILABLE_POLL_DELAY;
          return;
        }
        if (!runtime.current || Date.now() - lastResponse > 12_000) {
          if (runtime.current) {
            setError("A conexão da chamada foi interrompida.");
            closeMedia(true);
          }
          setSnapshot(null);
          setSnapshotError("Não foi possível consultar a disponibilidade de chamadas.");
          delay = UNAVAILABLE_POLL_DELAY;
        }
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) timer = setTimeout(() => void poll(), delay);
      }
    };
    refreshStatus.current = () => void poll();
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
      refreshStatus.current = null;
      active.current = false;
      closeMedia(true);
    };
  }, [api, canCheckCalls, closeMedia, path, startRecording, offeredCallId, incomingClientId]);

  const localStream = capture?.stream;
  useEffect(() => {
    if (!localStream) return;
    const tracks = localStream.getTracks();
    const update = () => {
      if (runtime.current?.devices.stream === localStream) setCapture(readLocalCapture(localStream));
    };
    tracks.forEach(track => track.addEventListener("ended", update));
    update();
    return () => tracks.forEach(track => track.removeEventListener("ended", update));
  }, [localStream]);

  const attachLocalVideo = useCallback((element: HTMLVideoElement | null) => {
    if (element) element.srcObject = localStream ?? null;
  }, [localStream]);

  const updateCall = (call: WhatsAppCall) => {
    snapshotEpoch.current += 1;
    setSnapshot(current => current && { ...current, calls: [call, ...current.calls.filter(entry => entry.id !== call.id)] });
  };

  const makeCall = async (video: boolean, incoming?: WhatsAppCall) => {
    if (running.current || waitingForStatus || !canCheckCalls || !active.current || !snapshot?.available || snapshot.ready === false || !canPlaceVoiceCall() ||
        (video && (!canPlaceVideoCall() || snapshot.canVideo !== true))) return;
    running.current = true;
    setBusy(true);
    setError(null);
    let devices: CallDevices | undefined;
    let started: WhatsAppCall | undefined;
    let requestedSignal = false;
    try {
      devices = await prepareCallDevices(video);
      if (!active.current) return;
      requestedSignal = true;
      const response = incoming ? await post(`${encodeURIComponent(incoming.id)}/accept`) : await post("start", { video });
      started = response?.call;
      if (!started) throw new Error("Resposta de chamada inválida");
      if (!active.current) return;
      updateCall(started);
      if (started.state === "ended" || !started.isOwner) throw new Error("A chamada não pertence a esta aba");
      const local: CallRuntime = {
        id: started.id, devices, media: null, cursor: 0,
        connected: Boolean(started.connectedAt) || started.state === "active",
        recordingEnabled: response?.recordingEnabled === true,
        recordingStarted: false,
      };
      runtime.current = local;
      const callPath = `${encodeURIComponent(local.id)}/media`;
      const media = await openCallMedia({
        callId: local.id, devices,
        send: async event => {
          if (runtime.current === local && active.current) await post(callPath, { event });
        },
        onFrame: frame => {
          const canvas = remoteCanvas.current;
          if (!canvas || runtime.current !== local) return;
          if (canvas.width !== frame.displayWidth || canvas.height !== frame.displayHeight) {
            canvas.width = frame.displayWidth;
            canvas.height = frame.displayHeight;
          }
          canvas.getContext("2d")?.drawImage(frame, 0, 0);
        },
        onFailure: () => {
          if (!active.current || runtime.current !== local) return;
          setError("A conexão de mídia da chamada foi interrompida.");
          closeMedia(true);
        },
      });
      if (runtime.current !== local || !active.current) await media.stop();
      else {
        local.media = media;
        setCapture(readLocalCapture(devices.stream));
        startRecording(local);
      }
    } catch (error) {
      if (active.current) {
        const status = callRequestError(error)?.response?.status;
        const uncertain = requestedSignal && !started &&
          (!status || status >= 500);
        if (uncertain) {
          snapshotEpoch.current += 1;
          setWaitingForStatus(true);
          setError("Não foi possível confirmar a chamada. Aguarde a atualização do estado antes de tentar novamente.");
        } else {
          setError(actionError(error));
        }
      }
      if (runtime.current?.id === started?.id) closeMedia();
    } finally {
      if (devices && runtime.current?.devices !== devices) await releaseCallDevices(devices);
      if (started?.isOwner && started.state !== "ended" && runtime.current?.id !== started.id) {
        void post(`${encodeURIComponent(started.id)}/end`).catch(() => undefined);
      }
      running.current = false;
      if (active.current) setBusy(false);
    }
  };

  const signal = async (call: WhatsAppCall, action: "reject" | "end") => {
    if (running.current || !active.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    if (action === "end") closeMedia();
    try {
      const updated = (await post(`${encodeURIComponent(call.id)}/${action}`))?.call;
      if (active.current && updated) updateCall(updated);
      if (updated?.state === "ended") refreshWhatsAppCallHistory(chatId);
    } catch (error) {
      if (active.current) setError(actionError(error));
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  };

  const callsAvailable = canCheckCalls && snapshot?.available === true;
  const voiceAvailable = canPlaceVoiceCall();
  const videoAvailable = canPlaceVideoCall() && snapshot?.canVideo === true;
  const call = callsAvailable ? snapshot.calls.find(entry => entry.state !== "ended" &&
    (!offeredCallId || entry.id === offeredCallId)) : undefined;
  const managedGlobally = !offeredCallId && globalIncoming && snapshot?.globalIncoming &&
    call?.direction === "INCOMING" && !runtime.current;
  const incoming = !managedGlobally && call?.direction === "INCOMING" && call.state === "incoming_ringing";
  useEffect(() => {
    if (managedGlobally && call?.state === "incoming_ringing" && seenIncoming.current === call.id) setOpen(false);
  }, [managedGlobally, call]);
  useEffect(() => {
    if (!offeredCallId || busy || runtime.current) return;
    if (accessLost || (snapshot && (!call || (call.state !== "incoming_ringing" && !call.isOwner)))) onIncomingComplete?.();
  }, [offeredCallId, busy, snapshot, call, onIncomingComplete, accessLost]);
  const canAnswer = callsAvailable && voiceAvailable && snapshot?.ready !== false && (!call?.video || videoAvailable);
  const unavailableReason = restrictedReason ?? snapshotError ??
    (!token ? "Entre no CRM para usar as chamadas." : null) ??
    (!secureTab ? "Abra o CRM em uma conexão segura para usar as chamadas." : null) ??
    (snapshot?.available === false ? "Este canal não oferece chamadas pelo WhatsApp." : null);
  const pendingAction = busy || waitingForStatus;
  const ownedCapture = call?.isOwner && runtime.current?.id === call.id ? capture : null;
  const awaitingAnswer = call?.direction === "OUTGOING" && call.isOwner && runtime.current?.id === call.id &&
    !call.connectedAt && (call.state === "initiating" || call.state === "ringing" || call.state === "connecting");
  const tone = snapshot?.ready === false ? null
    : incoming && !pendingAction && audioPreferences.ringEnabled ? "incoming"
    : awaitingAnswer && audioPreferences.dialToneEnabled ? "outgoing" : null;
  const toneCallId = tone ? call?.id : undefined;

  useEffect(() => {
    const output = toneOutput.current;
    setAudioBlocked(false);
    if (!tone || !toneCallId || !output) return;
    try {
      return startPhoneTone(output, audioPreferences, tone === "incoming", () => setAudioBlocked(true));
    } catch {
      setAudioBlocked(true);
    }
  }, [audioPreferences, tone, toneCallId]);

  const playTone = () => {
    const output = toneOutput.current;
    if (!output?.srcObject) return;
    const source = output.srcObject;
    void resumePhoneTone(output).then(
      () => { if (output.srcObject === source) setAudioBlocked(false); },
      () => { if (output.srcObject === source) setAudioBlocked(true); },
    );
  };

  const toggleCapture = (kind: "audio" | "video") => {
    const local = runtime.current;
    if (!ownedCapture || !local?.media || local.devices.stream !== ownedCapture.stream) return;
    const track = ownedCapture.stream.getTracks().find(track => track.kind === kind && track.readyState === "live");
    if (!track) return;
    track.enabled = !track.enabled;
    setCapture(readLocalCapture(ownedCapture.stream));
  };

  return (
    <>
      <audio ref={toneOutput} hidden />
      <OperationalIconButton
        label={`Chamadas pelo WhatsApp: ${name}`}
        tooltip={call ? stateLabels[call.state] : "Chamadas pelo WhatsApp"}
        tone="success"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpen(true);
          if (!callsAvailable) refreshStatus.current?.();
        }}
      >
        <WhatsAppIcon className="ip-action-brand" sx={{ fontSize: 18 }} aria-hidden="true" />
      </OperationalIconButton>
      <CrmDialog open={open} onClose={() => setOpen(false)} aria-labelledby="whatsapp-call-title" fullWidth maxWidth="sm">
        <DialogTitle id="whatsapp-call-title">Chamadas pelo WhatsApp</DialogTitle>
        <DialogContent>
          <p className="font-medium">{name}</p>
          {error && <Alert severity="error" className="mt-3">{error}</Alert>}
          {tone && audioBlocked && (
            <Alert severity="info" className="mt-3" action={
              <Button color="inherit" size="small" disabled={!toneOutput.current?.srcObject} onClick={playTone}>Ativar som</Button>
            }>
              O navegador bloqueou o som da chamada.
            </Alert>
          )}
          {unavailableReason && <Alert severity="info" className="mt-3">{unavailableReason}</Alert>}
          {!unavailableReason && !callsAvailable && <p role="status" className="mt-3">Consultando a disponibilidade de chamadas…</p>}
          {call && (
            <p role="status" className="mt-2 text-sm text-[var(--ip-muted)]">
              {stateLabels[call.state]} · {call.video ? "Vídeo" : "Voz"}{!incoming && !call.isOwner ? " · Em uso por outra aba ou operador" : ""}
            </p>
          )}
          {recording && ownedCapture && <p className="mt-1 text-sm text-[var(--ip-muted)]" role="status">Gravando áudio da chamada</p>}
          {callsAvailable && snapshot?.ready === false && <Alert severity="info" className="mt-3">O canal de chamadas está desconectado.</Alert>}
          {!managedGlobally && call?.isOwner && !runtime.current && !busy && call.state !== "incoming_ringing" && (
            <Alert severity="warning" className="mt-3">A chamada está aberta sem mídia nesta aba. Encerre a chamada para ligar novamente.</Alert>
          )}
          {callsAvailable && !voiceAvailable && <Alert severity="warning" className="mt-3">Este navegador não oferece acesso ao microfone para chamadas.</Alert>}
          {incoming && call.video && !videoAvailable && <Alert severity="warning" className="mt-3">A chamada de vídeo requer um navegador com suporte a WebCodecs.</Alert>}
          {call?.video && ownedCapture && (
            <div className="relative mt-3 overflow-hidden rounded-md bg-black">
              <canvas ref={remoteCanvas} aria-label="Vídeo do contato" className="block aspect-video w-full object-contain" />
              <video ref={attachLocalVideo} autoPlay muted playsInline aria-label="Preview da sua câmera" hidden={!ownedCapture.camera} className="absolute bottom-2 right-2 w-1/4 rounded border border-white object-cover" />
            </div>
          )}
          {ownedCapture && (
            <div role="group" aria-label="Controles de mídia local" className="mt-3 flex flex-wrap gap-2">
              <Button
                variant={ownedCapture.microphone ? "contained" : "outlined"}
                className={ownedCapture.microphone ? "ip-action-solid" : "ip-action-secondary"}
                data-action-tone="edit"
                startIcon={<ActionIcon name={ownedCapture.microphone ? "microphone" : "microphone-slash"} />}
                aria-pressed={ownedCapture.microphone === true} disabled={ownedCapture.microphone === null}
                title={ownedCapture.microphone === null ? "Microfone indisponível" : ownedCapture.microphone ? "Silenciar microfone" : "Reativar microfone"}
                onClick={() => toggleCapture("audio")}
              >Microfone</Button>
              {call?.video && (
                <Button
                  variant={ownedCapture.camera ? "contained" : "outlined"}
                  className={ownedCapture.camera ? "ip-action-solid" : "ip-action-secondary"}
                  data-action-tone="edit"
                  startIcon={<ActionIcon name={ownedCapture.camera ? "video-camera" : "video-camera-slash"} />}
                  aria-pressed={ownedCapture.camera === true} disabled={ownedCapture.camera === null}
                  title={ownedCapture.camera === null ? "Câmera indisponível" : ownedCapture.camera ? "Desligar câmera" : "Reativar câmera"}
                  onClick={() => toggleCapture("video")}
                >Câmera</Button>
              )}
            </div>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
          <Button onClick={() => setOpen(false)}>Fechar</Button>
          {!call && !offeredCallId && (
            <>
              <Button
                variant="contained"
                className="ip-action-solid"
                data-action-tone="success"
                startIcon={<ActionIcon name="phone-outgoing" />}
                disabled={!callsAvailable || pendingAction || !voiceAvailable || snapshot?.ready === false}
                onClick={() => void makeCall(false)}
              >
                Ligar por voz
              </Button>
              {callsAvailable && videoAvailable && (
                <Button
                  variant="outlined"
                  className="ip-action-secondary"
                  data-action-tone="success"
                  startIcon={<ActionIcon name="video-camera" />}
                  disabled={pendingAction || snapshot?.ready === false}
                  onClick={() => void makeCall(true)}
                >
                  Ligar por vídeo
                </Button>
              )}
            </>
          )}
          {incoming && call && (
            <>
              <Button
                className="ip-action-secondary"
                data-action-tone="danger"
                startIcon={<ActionIcon name="phone-disconnect" />}
                disabled={busy}
                color="error"
                onClick={() => void signal(call, "reject")}
              >
                Rejeitar
              </Button>
              <Button
                variant="contained"
                className="ip-action-solid"
                data-action-tone="success"
                startIcon={<ActionIcon name="phone-incoming" />}
                disabled={pendingAction || !canAnswer}
                onClick={() => void makeCall(call.video, call)}
              >
                Atender
              </Button>
            </>
          )}
          {!managedGlobally && !incoming && call?.isOwner && (
            <Button
              variant="contained"
              className="ip-action-solid"
              data-action-tone="danger"
              startIcon={<ActionIcon name="phone-disconnect" />}
              disabled={busy}
              color="error"
              onClick={() => void signal(call, "end")}
            >
              Encerrar chamada
            </Button>
          )}
        </DialogActions>
      </CrmDialog>
    </>
  );
}
