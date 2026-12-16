import { startCallRecording } from "./call-recording";

export interface CallDevices {
  audioContext: AudioContext;
  stream: MediaStream;
}

export interface BrowserCallMedia {
  receive: (message: string) => Promise<void>;
  startRecording: () => void;
  stop: () => Promise<Blob | null>;
}

export function canPlaceVoiceCall(): boolean {
  return typeof window !== "undefined" && window.isSecureContext &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof window.AudioContext === "function" && typeof window.RTCPeerConnection === "function";
}

export function canPlaceVideoCall(): boolean {
  return canPlaceVoiceCall() && typeof VideoEncoder !== "undefined" &&
    typeof VideoDecoder !== "undefined" && typeof VideoFrame !== "undefined";
}

export async function prepareCallDevices(video: boolean): Promise<CallDevices> {
  const audioContext = new AudioContext();
  let stream: MediaStream | undefined;
  // Start resuming from the original click, before awaiting network or import work.
  const resumed = audioContext.resume();
  void resumed.catch(() => undefined);
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video,
    });
    await resumed;
    return { audioContext, stream };
  } catch (error) {
    stream?.getTracks().forEach(track => track.stop());
    await audioContext.close().catch(() => undefined);
    throw error;
  }
}

export async function releaseCallDevices({ stream, audioContext }: CallDevices): Promise<void> {
  stream.getTracks().forEach(track => track.stop());
  if (audioContext.state !== "closed") await audioContext.close().catch(() => undefined);
}

export async function openCallMedia({ callId, devices, send, onFrame, onFailure }: {
  callId: string;
  devices: CallDevices;
  send: (event: string) => Promise<void>;
  onFrame: (frame: VideoFrame) => void;
  onFailure: () => void;
}): Promise<BrowserCallMedia> {
  const [{ decodeCallMediaMessage, encodeCallMediaEvent, WaCallMediaReceiver }, web] = await Promise.all([
    import("@zapo-js/voip-media"), import("@zapo-js/voip-media/web"),
  ]);
  const videoTrack = devices.stream.getVideoTracks()[0];
  const video = videoTrack ? new web.WaWebCallVideoReceiver({
    onFrame: frame => {
      try { onFrame(frame); }
      finally { frame.close(); }
    },
  }) : null;
  let stopped = false;
  let outbound = Promise.resolve();
  const receiver = new WaCallMediaReceiver({
    ...web.webMediaHost,
    callId,
    send: event => {
      outbound = outbound.then(async () => {
        if (!stopped) await send(encodeCallMediaEvent(event));
      }).catch(() => {
        if (!stopped) onFailure();
      });
    },
    ...(video ? { onInboundVideo: frame => video.push(frame) } : {}),
  });
  let audio: Awaited<ReturnType<typeof web.WaWebCallAudio.start>> | undefined;
  let camera: Awaited<ReturnType<typeof web.WaWebCallVideoSender.start>> | undefined;
  let recording: ReturnType<typeof startCallRecording> | undefined;
  let stopping: Promise<Blob | null> | undefined;

  const stop = () => stopping ??= (async () => {
    stopped = true;
    video?.close();
    await Promise.allSettled([audio?.stop(), camera?.stop()]);
    receiver.stop();
    return await recording?.stop() ?? null;
  })();

  try {
    await receiver.start();
    audio = await web.WaWebCallAudio.start({
      pushCapture(samples, capturedAtMs) {
        recording?.capture(samples);
        receiver.plane.pushCapture(samples, capturedAtMs);
      },
      pullPlayout(samples) {
        const count = receiver.plane.pullPlayout(samples);
        recording?.playout(samples);
        return count;
      },
    }, {
      microphone: devices.stream, audioContext: devices.audioContext,
    });
    if (videoTrack) camera = await web.WaWebCallVideoSender.start(receiver.plane, videoTrack);
    return {
      receive: async message => {
        if (!stopped) await receiver.receive(decodeCallMediaMessage(message));
      },
      startRecording: () => {
        if (!stopped) recording ??= startCallRecording(devices.audioContext);
      },
      stop,
    };
  } catch (error) {
    await stop();
    throw error;
  }
}
