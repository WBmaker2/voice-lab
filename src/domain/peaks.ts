export type AudioBufferLike = {
  sampleRate: number;
  length: number;
  numberOfChannels: number;
  duration: number;
  getChannelData(channel: number): Float32Array;
};

function clampSample(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(-1, value));
}

function monoValueAt(buffer: AudioBufferLike, index: number): number {
  const channels = Math.max(1, buffer.numberOfChannels);
  if (channels === 1) return buffer.getChannelData(0)[index] ?? 0;
  let sum = 0;
  for (let c = 0; c < channels; c += 1) sum += buffer.getChannelData(c)[index] ?? 0;
  return sum / channels;
}

/**
 * Downsample an audio buffer into per-bucket min/max peaks. Values are always
 * clamped to [-1, 1]; empty buffers and buffers shorter than the bucket count
 * are handled without throwing.
 */
export function computePeaks(
  buffer: AudioBufferLike,
  buckets = 240,
): { min: Float32Array; max: Float32Array } {
  const count = Math.max(1, Math.floor(Number.isFinite(buckets) ? buckets : 240));
  const min = new Float32Array(count);
  const max = new Float32Array(count);
  const length = Math.max(0, Math.floor(buffer.length));
  if (length === 0) return { min, max };

  if (length < count) {
    for (let i = 0; i < count; i += 1) {
      const index = Math.min(length - 1, Math.floor(((i + 0.5) * length) / count));
      const value = clampSample(monoValueAt(buffer, index));
      min[i] = value;
      max[i] = value;
    }
    return { min, max };
  }

  for (let i = 0; i < count; i += 1) {
    const start = Math.floor((i * length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * length) / count));
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = start; j < end && j < length; j += 1) {
      const value = clampSample(monoValueAt(buffer, j));
      if (value < lo) lo = value;
      if (value > hi) hi = value;
    }
    min[i] = lo === Infinity ? 0 : lo;
    max[i] = hi === -Infinity ? 0 : hi;
  }
  return { min, max };
}

/** Peak absolute sample value across every channel. */
export function peakOf(buffer: AudioBufferLike): number {
  let peak = 0;
  const channels = Math.max(1, buffer.numberOfChannels);
  for (let c = 0; c < channels; c += 1) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i += 1) {
      const value = Math.abs(data[i]);
      if (value > peak) peak = value;
    }
  }
  return peak;
}

/** Multiply every channel in place by the same gain. */
export function applyGain(buffer: AudioBufferLike, gain: number): AudioBufferLike {
  const channels = Math.max(1, buffer.numberOfChannels);
  for (let c = 0; c < channels; c += 1) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i += 1) data[i] *= gain;
  }
  return buffer;
}

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Scale a buffer in place so its loudest peak sits at `targetDb` (default
 * -1dBFS). Silent or near-silent buffers (peak < 1e-7) are returned untouched
 * so we never amplify numerical noise by dividing by ~0.
 */
export function normalizePeak<T extends AudioBufferLike>(buffer: T, targetDb = -1): T {
  const peak = peakOf(buffer);
  if (peak < 1e-7) return buffer;
  const target = dbToLinear(targetDb);
  return applyGain(buffer, target / peak) as T;
}

/** True when even the loudest sample is below a barely audible threshold. */
export function isTooQuiet(buffer: AudioBufferLike, threshold = 0.001): boolean {
  return peakOf(buffer) < threshold;
}
