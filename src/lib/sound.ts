/** Small sounds, made on the spot so there are no files to load. Off until asked for. */
const KEY = "bulk-unsubscribe-sound";
const listeners = new Set<() => void>();
let context: AudioContext | null = null;

export function readSound(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

export function watchSound(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function toggleSound(): void {
  try {
    if (readSound()) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, "on");
  } catch {
    // Storage is switched off, so this choice can't be remembered.
  }
  for (const listener of listeners) listener();
  play("stamp");
}

/** A short tone that slides from one pitch to another. */
function tone(at: AudioContext, from: number, to: number, seconds: number, volume: number, wait = 0) {
  const start = at.currentTime + wait;
  const wave = at.createOscillator();
  const level = at.createGain();
  wave.frequency.setValueAtTime(from, start);
  wave.frequency.exponentialRampToValueAtTime(to, start + seconds);
  level.gain.setValueAtTime(volume, start);
  level.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  wave.connect(level).connect(at.destination);
  wave.start(start);
  wave.stop(start + seconds);
}

/** A burst of noise: paper, or a stamp hitting the table. */
function noise(at: AudioContext, seconds: number, pitch: number, volume: number) {
  const buffer = at.createBuffer(1, Math.ceil(at.sampleRate * seconds), at.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = at.createBufferSource();
  const filter = at.createBiquadFilter();
  const level = at.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.value = pitch;
  level.gain.value = volume;
  source.connect(filter).connect(level).connect(at.destination);
  source.start();
}

export type Sound = "stamp" | "lift" | "post" | "keep" | "done";

export function play(sound: Sound): void {
  if (!readSound() || typeof AudioContext === "undefined") return;
  context ??= new AudioContext();
  const at = context;
  void at.resume();
  if (sound === "stamp") {
    tone(at, 170, 55, 0.13, 0.5);
    noise(at, 0.06, 900, 0.5);
  } else if (sound === "lift") {
    noise(at, 0.09, 3200, 0.25);
  } else if (sound === "post") {
    noise(at, 0.16, 1800, 0.35);
    tone(at, 120, 60, 0.18, 0.45, 0.08);
  } else if (sound === "keep") {
    tone(at, 520, 780, 0.14, 0.18);
  } else {
    [392, 523, 659, 784].forEach((pitch, i) => tone(at, pitch, pitch, 0.32, 0.16, i * 0.09));
  }
}
