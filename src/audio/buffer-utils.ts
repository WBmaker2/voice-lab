import type { AudioBufferLike } from "../domain/peaks";

export const TARGET_SAMPLE_RATE = 44100;

/** Create a mono AudioBuffer, falling back to an OfflineAudioContext if needed. */
export function createMonoBuffer(length: number, sampleRate = TARGET_SAMPLE_RATE): AudioBuffer {
  const frames = Math.max(1, Math.floor(length));
  try {
    return new AudioBuffer({ length: frames, numberOfChannels: 1, sampleRate });
  } catch {
    const ctx = new OfflineAudioContext(1, frames, sampleRate);
    return ctx.createBuffer(1, frames, sampleRate);
  }
}

function monoValueAt(buffer: AudioBufferLike, position: number): number {
  const length = buffer.length;
  if (length <= 0) return 0;
  const clamped = Math.min(length - 1, Math.max(0, position));
  const i0 = Math.floor(clamped);
  const i1 = Math.min(length - 1, i0 + 1);
  const frac = clamped - i0;
  const channels = Math.max(1, buffer.numberOfChannels);
  let sum = 0;
  for (let c = 0; c < channels; c += 1) {
    const data = buffer.getChannelData(c);
    const a = data[i0] ?? 0;
    const b = data[i1] ?? a;
    sum += a + (b - a) * frac;
  }
  return sum / channels;
}

/**
 * Average channels to mono and linearly resample to `sampleRate`. When
 * `maxFrames` is provided the result is also trimmed to that many frames.
 */
export function resampleToMono(
  input: AudioBufferLike,
  sampleRate = TARGET_SAMPLE_RATE,
  maxFrames?: number,
): AudioBuffer {
  const naturalFrames = Math.max(1, Math.round(input.duration * sampleRate));
  const frames = Math.max(1, Math.min(naturalFrames, maxFrames ?? naturalFrames));
  const output = createMonoBuffer(frames, sampleRate);
  const dest = output.getChannelData(0);

  const sourceRate = input.sampleRate;
  const ratio = sourceRate / sampleRate;
  for (let i = 0; i < frames; i += 1) {
    const pos = i * ratio;
    if (pos >= input.length) break;
    dest[i] = monoValueAt(input, pos);
  }
  return output;
}

/** Copy a time range (seconds) out of a buffer, preserving channel count. */
export function trimBuffer(buffer: AudioBuffer, startSec: number, endSec: number): AudioBuffer {
  const sampleRate = buffer.sampleRate;
  const total = buffer.length;
  const start = Math.min(total, Math.max(0, Math.round((Number.isFinite(startSec) ? startSec : 0) * sampleRate)));
  const end = Math.min(total, Math.max(start + 1, Math.round((Number.isFinite(endSec) ? endSec : buffer.duration) * sampleRate)));
  const frames = Math.max(1, end - start);
  const channels = Math.max(1, Math.min(2, buffer.numberOfChannels));
  let output: AudioBuffer;
  try {
    output = new AudioBuffer({ length: frames, numberOfChannels: channels, sampleRate });
  } catch {
    output = new OfflineAudioContext(channels, frames, sampleRate).createBuffer(channels, frames, sampleRate);
  }
  for (let c = 0; c < channels; c += 1) {
    const src = buffer.getChannelData(c);
    const dest = output.getChannelData(c);
    for (let i = 0; i < frames; i += 1) dest[i] = src[start + i] ?? 0;
  }
  return output;
}

/** Wrap raw PCM in a mono AudioBuffer at its native sample rate. */
export function audioBufferFromPcm(samples: Float32Array, sampleRate: number): AudioBuffer {
  const buffer = createMonoBuffer(samples.length, sampleRate);
  const dest = buffer.getChannelData(0);
  dest.set(samples.subarray(0, Math.min(samples.length, dest.length)));
  return buffer;
}

/** True when the buffer's loudest sample is at or below `threshold`. */
export function silenceRatio(buffer: AudioBufferLike, threshold = 0.01): number {
  const length = buffer.length;
  if (length <= 0) return 1;
  const data = buffer.getChannelData(0);
  let quiet = 0;
  for (let i = 0; i < length; i += 1) {
    if (Math.abs(data[i]) < threshold) quiet += 1;
  }
  return quiet / length;
}
