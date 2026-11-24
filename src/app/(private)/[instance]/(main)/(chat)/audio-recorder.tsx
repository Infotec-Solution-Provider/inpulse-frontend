import { Mic, Square } from "lucide-react";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

interface AudioRecorderProps {
  onAudioRecorded?: (file: File) => void;
}

const formatTime = (time: number) => {
  const minutes = Math.floor(time / 60);
  const seconds = time % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};

const audioExtensions: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/aac": "aac",
};

async function hasAudioSignal(file: File): Promise<boolean> {
  const decoder = new OfflineAudioContext(1, 1, 16_000);
  const audio = await decoder.decodeAudioData(await file.arrayBuffer());
  // Ignore near-digital silence without requiring speech to reach a target volume.
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    if (audio.getChannelData(channel).some((sample) => Math.abs(sample) >= 0.0001)) {
      return true;
    }
  }
  return false;
}

export default function AudioRecorder({ onAudioRecorded }: AudioRecorderProps) {
  const [status, setStatus] = useState<"idle" | "starting" | "recording" | "checking">("idle");
  const sessionRef = useRef<symbol | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const releaseMicrophone = () => {
    clearTimer();
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  };

  useEffect(() => {
    return () => {
      sessionRef.current = null;
      releaseMicrophone();
    };
  }, []);

  const startRecording = async () => {
    if (sessionRef.current) return;
    const session = Symbol();
    sessionRef.current = session;
    setStatus("starting");

    const finish = () => {
      if (sessionRef.current !== session) return;
      sessionRef.current = null;
      releaseMicrophone();
      setStatus("idle");
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (sessionRef.current !== session) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      mediaRecorder.onerror = () => {
        if (sessionRef.current !== session) return;
        finish();
        toast.error("A gravação falhou. Grave o áudio novamente.");
      };

      mediaRecorder.onstop = async () => {
        if (sessionRef.current !== session) return;
        releaseMicrophone();
        setStatus("checking");

        try {
          const [mimeType] = (chunks[0]?.type || mediaRecorder.mimeType).split(";");
          const extension = audioExtensions[mimeType];
          if (chunks.length === 0 || !extension) {
            toast.error("Não foi possível gravar um áudio reproduzível. Grave novamente.");
            return;
          }

          const file = new File(chunks, `audio.${extension}`, { type: mimeType });
          const hasSignal = await hasAudioSignal(file);
          if (sessionRef.current !== session) return;

          if (hasSignal) {
            onAudioRecorded?.(file);
          } else {
            toast.error("A gravação ficou sem som. Confira o microfone e grave novamente.");
          }
        } catch {
          if (sessionRef.current === session) {
            toast.error("Não foi possível reproduzir a gravação. Grave o áudio novamente.");
          }
        } finally {
          finish();
        }
      };

      mediaRecorder.start();
      setStatus("recording");
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch {
      if (sessionRef.current !== session) return;
      finish();
      toast.error("Não foi possível iniciar a gravação. Confira o acesso ao microfone.");
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder?.state !== "recording") return;
    clearTimer();
    setStatus("checking");
    recorder.stop();
  };

  return (
    <div className="ip-composer-recorder">
      {status !== "recording" ? (
        <OperationalIconButton label="Gravar áudio" disabled={status !== "idle"} onClick={startRecording}>
          <UiIcon icon={Mic} scale="toolbar" />
        </OperationalIconButton>
      ) : (
        <OperationalIconButton
          label="Parar gravação"
          className="ip-composer-recording-stop"
          onClick={stopRecording}
        >
          <UiIcon icon={Square} scale="toolbar" />
        </OperationalIconButton>
      )}

      {status === "recording" && (
        <span className="ip-composer-recording-time" role="status">
          Gravando {formatTime(recordingTime)}
        </span>
      )}
    </div>
  );
}
