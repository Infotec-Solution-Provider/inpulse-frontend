const SAMPLE_RATE = 16_000;
const BLOCK_SAMPLES = SAMPLE_RATE / 10;
const MAX_RECORDING_BYTES = 24 * 1024 * 1024;
const MIME_TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];

export function startCallRecording(context: AudioContext) {
  const mimeType = typeof MediaRecorder === "function"
    ? MIME_TYPES.find(type => MediaRecorder.isTypeSupported(type))
    : undefined;
  if (!mimeType) throw new Error("O navegador não oferece um formato para gravar a chamada.");

  const destination = context.createMediaStreamDestination();
  destination.channelCount = 1;
  const chunks: Blob[] = [];
  const block = new Float32Array(BLOCK_SAMPLES);
  let microphone = new Float32Array(0);
  let blockLength = 0;
  let nextStart = 0;
  let bytes = 0;
  let lastSource: AudioBufferSourceNode | undefined;
  let stopping = false;
  let result: Promise<Blob | null> | undefined;
  let recordingError: Error | undefined;

  try {
    const recorder = new MediaRecorder(destination.stream, { mimeType, audioBitsPerSecond: 24_000 });
    recorder.addEventListener("dataavailable", event => {
      if (recordingError || !event.data.size) return;
      bytes += event.data.size;
      if (bytes > MAX_RECORDING_BYTES) {
        fail(new Error("A gravação excedeu o tamanho suportado."));
        return;
      }
      chunks.push(event.data);
    });
    recorder.addEventListener("error", () => fail(new Error("Não foi possível gravar a chamada.")));
    const completed = new Promise<void>(resolve => {
      recorder.addEventListener("stop", () => resolve(), { once: true });
    });
    recorder.start(1_000);

    function fail(error: Error) {
      recordingError ??= error;
      if (recorder.state !== "inactive") recorder.stop();
    }

    function queueBlock() {
      if (!blockLength) return;
      const buffer = context.createBuffer(1, blockLength, SAMPLE_RATE);
      buffer.getChannelData(0).set(block.subarray(0, blockLength));
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(destination);
      source.addEventListener("ended", () => source.disconnect(), { once: true });
      if (nextStart < context.currentTime) nextStart = context.currentTime + 0.06;
      source.start(nextStart);
      nextStart += buffer.duration;
      lastSource = source;
      blockLength = 0;
    }

    async function complete() {
      try {
        if (!recordingError && recorder.state !== "inactive") {
          // Let the final PCM block reach the encoder before closing the audio context.
          queueBlock();
          if (lastSource && nextStart > context.currentTime) {
            const source = lastSource;
            await new Promise<void>(resolve => {
              const finish = () => {
                clearTimeout(timer);
                source.removeEventListener("ended", finish);
                resolve();
              };
              const timer = setTimeout(finish, 1_000);
              source.addEventListener("ended", finish, { once: true });
            });
          }
          if (recorder.state === "recording") recorder.stop();
        }
        await completed;
        if (recordingError) throw recordingError;
        return lastSource && bytes ? new Blob(chunks, { type: mimeType }) : null;
      } finally {
        if (recorder.state !== "inactive") recorder.stop();
        destination.stream.getTracks().forEach(track => track.stop());
      }
    }

    return {
      capture(samples: Float32Array) {
        if (stopping || recordingError) return;
        // The call adapter overwrites the capture buffer with playout on the same audio tick.
        if (microphone.length !== samples.length) microphone = new Float32Array(samples.length);
        microphone.set(samples);
      },
      playout(samples: Float32Array) {
        if (stopping || recordingError || microphone.length !== samples.length) return;
        try {
          for (let i = 0; i < samples.length; i++) {
            block[blockLength++] = Math.max(-1, Math.min(1, 0.707 * (microphone[i] + samples[i])));
            if (blockLength === block.length) queueBlock();
          }
        } catch {
          fail(new Error("Não foi possível preparar o áudio da chamada."));
        }
      },
      stop() {
        stopping = true;
        return result ??= complete();
      },
    };
  } catch (error) {
    destination.stream.getTracks().forEach(track => track.stop());
    throw error;
  }
}
