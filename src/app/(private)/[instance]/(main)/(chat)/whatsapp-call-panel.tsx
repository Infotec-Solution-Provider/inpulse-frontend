"use client";

import { Alert, Button, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { isAxiosError, type AxiosInstance } from "axios";
import { Phone, PhoneOff, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import {
  canPlaceVideoCall, canPlaceVoiceCall, openCallMedia, prepareCallDevices, releaseCallDevices,
  type BrowserCallMedia, type CallDevices,
} from "@/lib/whatsapp-calling/browser-media";

interface WhatsAppCall {
  id: string;
  direction: "INCOMING" | "OUTGOING";
  video: boolean;
  state: "initiating" | "ringing" | "incoming_ringing" | "connecting" | "active" | "on_hold" | "ended";
  isOwner: boolean;
}

interface CallsSnapshot {
  available: boolean;
  canVideo?: boolean;
  ready?: boolean;
  calls: WhatsAppCall[];
  media: Array<{ sequence: number; callId: string; message: string }>;
  cursor: number;
}

interface CallRuntime {
  id: string;
  devices: CallDevices;
  media: BrowserCallMedia | null;
  cursor: number;
}

const stateLabels: Record<WhatsAppCall["state"], string> = {
  initiating: "Iniciando", ringing: "Chamando", incoming_ringing: "Chamada recebida",
  connecting: "Conectando", active: "Em chamada", on_hold: "Em espera", ended: "Encerrada",
};

let tabId: string | undefined;

function tabHeader(token: string) {
  tabId ||= crypto.randomUUID();
  return { Authorization: `Bearer ${token}`, "X-WhatsApp-Call-Tab": tabId };
}

function actionError(error: unknown): string {
  if (error instanceof DOMException && error.name === "NotAllowedError") return "Permita o acesso ao microfone e, para vídeo, à câmera.";
  if (error instanceof DOMException && error.name === "NotFoundError") return "O navegador não encontrou o microfone ou a câmera.";
  if (isAxiosError(error)) {
    if (error.response?.status === 409) return "A chamada mudou de estado. Aguarde a atualização e tente novamente.";
    if (error.response?.status === 403) return "Esta chamada não está disponível para o seu atendimento.";
  }
  return "Não foi possível concluir a ação da chamada.";
}

export default function WhatsAppCallPanel({ api, token, chatId, name }: {
  api: AxiosInstance;
  token: string;
  chatId: number;
  name: string;
}) {
  const path = `/api/whatsapp/chats/${chatId}/calls`;
  const [snapshot, setSnapshot] = useState<CallsSnapshot | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [waitingForStatus, setWaitingForStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<MediaStream | null>(null);
  const active = useRef(false);
  const running = useRef(false);
  const snapshotEpoch = useRef(0);
  const runtime = useRef<CallRuntime | null>(null);
  const seenIncoming = useRef<string | null>(null);
  const localVideo = useRef<HTMLVideoElement | null>(null);
  const remoteCanvas = useRef<HTMLCanvasElement | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const post = useCallback(async (suffix: string, body?: { video: boolean } | { event: string }) => {
    const { data } = await api.post<{ call: WhatsAppCall }>(`${path}/${suffix}`, body, {
      headers: tabHeader(tokenRef.current), timeout: 38_000,
    });
    return data?.call;
  }, [api, path]);

  const closeMedia = useCallback((end = false) => {
    const local = runtime.current;
    runtime.current = null;
    if (!local) return;
    void releaseCallDevices(local.devices);
    void local.media?.stop().catch(() => undefined);
    if (active.current) setPreview(null);
    if (end) void post(`${encodeURIComponent(local.id)}/end`).catch(() => undefined);
  }, [post]);

  useEffect(() => {
    if (!window.isSecureContext || typeof crypto.randomUUID !== "function") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastResponse = Date.now();
    active.current = true;

    const poll = async () => {
      let pollAgain = true;
      let delay = runtime.current ? 350 : 2_000;
      const previous = runtime.current;
      const epoch = snapshotEpoch.current;
      try {
        const { data } = await api.get<CallsSnapshot>(path, {
          params: { after: previous?.cursor ?? 0 }, signal: controller.signal, headers: tabHeader(tokenRef.current), timeout: 8_500,
        });
        if (controller.signal.aborted || epoch !== snapshotEpoch.current) return;
        lastResponse = Date.now();
        setSnapshot(data);
        setWaitingForStatus(false);
        if (!data.available) {
          closeMedia(true);
          setOpen(false);
          pollAgain = false;
          return;
        }
        const incoming = data.calls.find(call => call.direction === "INCOMING" && call.state === "incoming_ringing" && !runtime.current);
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
        if (isAxiosError(error) && (error.response?.status === 403 || error.response?.status === 404)) {
          closeMedia(true);
          setSnapshot(null);
          pollAgain = false;
          return;
        }
        if (!isAxiosError(error) || Date.now() - lastResponse > 12_000) {
          if (runtime.current) {
            setError("A conexão da chamada foi interrompida.");
            closeMedia(true);
          }
          delay = 3_000;
        }
      } finally {
        if (pollAgain && !controller.signal.aborted) timer = setTimeout(() => void poll(), delay);
      }
    };
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
      active.current = false;
      closeMedia(true);
    };
  }, [api, closeMedia, path]);

  useEffect(() => {
    if (localVideo.current && open) localVideo.current.srcObject = preview;
  }, [open, preview]);

  const updateCall = (call: WhatsAppCall) => {
    snapshotEpoch.current += 1;
    setSnapshot(current => current && { ...current, calls: [call, ...current.calls.filter(entry => entry.id !== call.id)] });
  };

  const makeCall = async (video: boolean, incoming?: WhatsAppCall) => {
    if (running.current || waitingForStatus || !active.current || !snapshot?.available || snapshot.ready === false || !canPlaceVoiceCall() ||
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
      started = incoming ? await post(`${encodeURIComponent(incoming.id)}/accept`) : await post("start", { video });
      if (!started) throw new Error("Resposta de chamada inválida");
      if (!active.current) return;
      updateCall(started);
      if (started.state === "ended" || !started.isOwner) throw new Error("A chamada não pertence a esta aba");
      const local: CallRuntime = { id: started.id, devices, media: null, cursor: 0 };
      runtime.current = local;
      if (video) setPreview(devices.stream);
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
      else local.media = media;
    } catch (error) {
      if (active.current) {
        const uncertain = requestedSignal && !started &&
          (!isAxiosError(error) || !error.response || error.response.status >= 500);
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
      const updated = await post(`${encodeURIComponent(call.id)}/${action}`);
      if (active.current && updated) updateCall(updated);
    } catch (error) {
      if (active.current) setError(actionError(error));
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  };

  if (!snapshot?.available) return null;
  const voiceAvailable = canPlaceVoiceCall();
  const videoAvailable = canPlaceVideoCall() && snapshot.canVideo === true;
  const call = snapshot.calls.find(entry => entry.state !== "ended");
  const incoming = call?.direction === "INCOMING" && call.state === "incoming_ringing";
  const canAnswer = voiceAvailable && snapshot.ready !== false && (!call?.video || videoAvailable);
  const pendingAction = busy || waitingForStatus;

  return (
    <>
      <OperationalIconButton label={`Chamadas pelo WhatsApp: ${name}`} tooltip={call ? stateLabels[call.state] : "Chamadas pelo WhatsApp"} onClick={() => setOpen(true)}>
        <Phone size={18} />
      </OperationalIconButton>
      <CrmDialog open={open} onClose={() => setOpen(false)} aria-labelledby="whatsapp-call-title" fullWidth maxWidth="sm">
        <DialogTitle id="whatsapp-call-title">Chamadas pelo WhatsApp</DialogTitle>
        <DialogContent>
          <p className="font-medium">{name}</p>
          {error && <Alert severity="error" className="mt-3">{error}</Alert>}
          {call && (
            <p role="status" className="mt-2 text-sm text-[var(--ip-muted)]">
              {stateLabels[call.state]} · {call.video ? "Vídeo" : "Voz"}{!incoming && !call.isOwner ? " · Em outra aba" : ""}
            </p>
          )}
          {snapshot.ready === false && <Alert severity="info" className="mt-3">O canal de chamadas está desconectado.</Alert>}
          {call?.isOwner && !runtime.current && !busy && call.state !== "incoming_ringing" && (
            <Alert severity="warning" className="mt-3">A chamada está aberta sem mídia nesta aba. Encerre a chamada para ligar novamente.</Alert>
          )}
          {!voiceAvailable && <Alert severity="warning" className="mt-3">Este navegador não oferece acesso ao microfone para chamadas.</Alert>}
          {incoming && call.video && !videoAvailable && <Alert severity="warning" className="mt-3">A chamada de vídeo requer um navegador com suporte a WebCodecs.</Alert>}
          {call?.video && call.isOwner && preview && (
            <div className="relative mt-3 overflow-hidden rounded-md bg-black">
              <canvas ref={remoteCanvas} aria-label="Vídeo do contato" className="block aspect-video w-full object-contain" />
              <video ref={localVideo} autoPlay muted playsInline aria-label="Preview da sua câmera" className="absolute bottom-2 right-2 w-1/4 rounded border border-white object-cover" />
            </div>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
          <Button onClick={() => setOpen(false)}>Fechar</Button>
          {!call && (
            <>
              <Button variant="contained" startIcon={<Phone size={18} />} disabled={pendingAction || !voiceAvailable || snapshot.ready === false} onClick={() => void makeCall(false)}>Ligar por voz</Button>
              {videoAvailable && <Button variant="outlined" startIcon={<Video size={18} />} disabled={pendingAction || snapshot.ready === false} onClick={() => void makeCall(true)}>Ligar por vídeo</Button>}
            </>
          )}
          {incoming && call && (
            <>
              <Button startIcon={<PhoneOff size={18} />} disabled={busy} color="error" onClick={() => void signal(call, "reject")}>Rejeitar</Button>
              <Button variant="contained" startIcon={<Phone size={18} />} disabled={pendingAction || !canAnswer} onClick={() => void makeCall(call.video, call)}>Atender</Button>
            </>
          )}
          {!incoming && call?.isOwner && <Button variant="contained" startIcon={<PhoneOff size={18} />} disabled={busy} color="error" onClick={() => void signal(call, "end")}>Encerrar chamada</Button>}
        </DialogActions>
      </CrmDialog>
    </>
  );
}
