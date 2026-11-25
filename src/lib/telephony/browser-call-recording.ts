const preferredTypes = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];

export interface BrowserCallRecording {
  setRemoteTrack: (track: MediaStreamTrack) => void;
  setMicrophoneAudible: (audible: boolean) => void;
  finish: () => Promise<Blob | null>;
}

export function startBrowserCallRecording(
  localTrack: MediaStreamTrack,
  remoteTrack: MediaStreamTrack,
  maxBytes: number,
): BrowserCallRecording {
  const mimeType = globalThis.MediaRecorder && preferredTypes.find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error("O navegador não oferece um formato de gravação compatível.");

  const context = new AudioContext();
  const destination = context.createMediaStreamDestination();
  destination.channelCount = 1;
  const microphoneLevel = context.createGain();
  const remoteLevel = context.createGain();
  microphoneLevel.gain.value = 0.5;
  remoteLevel.gain.value = 0.5;
  microphoneLevel.connect(destination);
  remoteLevel.connect(destination);
  const localSource = context.createMediaStreamSource(new MediaStream([localTrack]));
  localSource.connect(microphoneLevel);
  let farSource = context.createMediaStreamSource(new MediaStream([remoteTrack]));
  farSource.connect(remoteLevel);

  let recorder: MediaRecorder;
  const release = () => {
    destination.stream.getTracks().forEach(track => track.stop());
    void context.close().catch(() => {});
  };
  try {
    recorder = new MediaRecorder(destination.stream, { mimeType, audioBitsPerSecond: 48000 });
  } catch (error) {
    release();
    throw error;
  }

  let invalid = false;
  let size = 0;
  let started = context.state === "running";
  const chunks: Blob[] = [];
  void context.resume().then(() => { started = true; }).catch(() => { invalid = true; });
  const finished = new Promise<Blob | null>(resolve => {
    recorder.ondataavailable = ({ data }) => {
      if (invalid || !data.size) return;
      size += data.size;
      if (size > maxBytes) {
        invalid = true;
        chunks.length = 0;
        if (recorder.state !== "inactive") recorder.stop();
        return;
      }
      chunks.push(data);
    };
    recorder.onerror = () => { invalid = true; };
    recorder.onstop = () => {
      const recording = !invalid && started && size ? new Blob(chunks, { type: recorder.mimeType }) : null;
      release();
      resolve(recording);
    };
  });
  try {
    recorder.start(1000);
  } catch (error) {
    release();
    throw error;
  }

  return {
    setRemoteTrack: track => {
      if (track === remoteTrack || recorder.state === "inactive") return;
      const replacement = context.createMediaStreamSource(new MediaStream([track]));
      replacement.connect(remoteLevel);
      farSource.disconnect();
      farSource = replacement;
      remoteTrack = track;
    },
    setMicrophoneAudible: audible => { microphoneLevel.gain.value = audible ? 0.5 : 0; },
    finish: () => {
      if (recorder.state !== "inactive") recorder.stop();
      return finished;
    },
  };
}
