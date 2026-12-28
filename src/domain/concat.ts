import type { AudioBufferLike } from "./peaks";

export const DUO_GAP_SEC = 0.35;
export const DUO_MAX_SEC = 20;

export type BufferFactory = (length: number, sampleRate: number) => AudioBufferLike;

export const defaultBufferFactory: BufferFactory = (length, sampleRate) => {
  return new AudioBuffer({ length, numberOfChannels: 1, sampleRate });
};

export type ConcatResult = {
  buffer: AudioBufferLike;
  rawDurationSec: number;
  durationSec: number;
  trimmed: boolean;
  gapSec: number;
  sampleRate: number;
};

function readMonoLinear(buffer: AudioBufferLike, sourcePosition: number): number {
  const length = buffer.length;
  if (length <= 0 || sourcePosition < 0 || sourcePosition >= length) return 0;
  const i0 = Math.floor(sourcePosition);
  const i1 = Math.min(length - 1, i0 + 1);
  const frac = sourcePosition - i0;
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
 * Join several clips into one mono buffer with a silent gap between them.
 * Output is limited to `maxSec` (20s by default); `trimmed` tells the caller
 * when the tail was cut so the UI can explain it honestly.
 */
export function concatBuffers(
  buffers: AudioBufferLike[],
  options: {
    gapSec?: number;
    maxSec?: number;
    sampleRate?: number;
    createBuffer?: BufferFactory;
  } = {},
): ConcatResult {
  const gapSec = Math.max(0, options.gapSec ?? DUO_GAP_SEC);
  const maxSec = Math.max(0.1, options.maxSec ?? DUO_MAX_SEC);
  const sampleRate = options.sampleRate && options.sampleRate > 0 ? options.sampleRate : 44100;
  const createBuffer = options.createBuffer ?? defaultBufferFactory;

  const valid = buffers.filter((buffer) => buffer && buffer.length > 0);
  const rawDurationSec =
    valid.reduce((sum, buffer) => sum + buffer.duration, 0) + Math.max(0, valid.length - 1) * gapSec;
  const outLength = Math.max(1, Math.min(Math.ceil(rawDurationSec * sampleRate), Math.round(maxSec * sampleRate)));
  const output = createBuffer(outLength, sampleRate);
  const out = output.getChannelData(0);

  let writePos = 0;
  for (let index = 0; index < valid.length; index += 1) {
    if (writePos >= outLength) break;
    if (index > 0) writePos += Math.round(gapSec * sampleRate);
    const buffer = valid[index];
    const targetSamples = Math.ceil(buffer.duration * sampleRate);
    const ratio = buffer.sampleRate / sampleRate;
    for (let j = 0; j < targetSamples && writePos + j < outLength; j += 1) {
      out[writePos + j] = readMonoLinear(buffer, j * ratio);
    }
    writePos += targetSamples;
  }

  const durationSec = outLength / sampleRate;
  return {
    buffer: output,
    rawDurationSec,
    durationSec,
    trimmed: rawDurationSec > maxSec + 1e-6,
    gapSec,
    sampleRate,
  };
}
