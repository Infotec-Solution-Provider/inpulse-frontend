import type { AudioPreferences } from "./audio-preferences";
const toneContexts = new WeakMap<HTMLAudioElement, AudioContext>();
export async function resumePhoneTone(output: HTMLAudioElement) {
  await Promise.all([toneContexts.get(output)?.resume(), output.play()]);
}

/** Local tone only. The remote conversation always has its own audio element. */
export function startPhoneTone(output: HTMLAudioElement, preferences: AudioPreferences, ring: boolean, blocked: () => void): () => void {
  const context = new AudioContext(), destination = context.createMediaStreamDestination();
  toneContexts.set(output, context);
  const oscillator = context.createOscillator(), gain = context.createGain();
  oscillator.frequency.value = ring ? 440 : 425;
  gain.gain.value = 0.08;
  oscillator.connect(gain).connect(destination); oscillator.start();
  output.srcObject = destination.stream; output.volume = preferences.outputVolume;
  let stopped = false;
  const sinkId = ring ? preferences.ringOutputId : preferences.outputId;
  const sink = typeof output.setSinkId === "function"
    ? output.setSinkId(sinkId).catch(() => undefined)
    : Promise.resolve();
  void sink.then(() => stopped ? undefined : resumePhoneTone(output)).catch(() => {
    if (!stopped) blocked();
  });
  let audible = true;
  const timer = setInterval(() => { audible = !audible; gain.gain.value = audible ? 0.08 : 0; }, ring ? 1000 : 800);
  return () => {
    stopped = true;
    clearInterval(timer);
    oscillator.stop();
    output.pause();
    output.srcObject = null;
    toneContexts.delete(output);
    void context.close().catch(() => undefined);
  };
}
