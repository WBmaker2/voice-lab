import type { AudioBufferLike } from "./peaks";
import type { EffectParams, Language } from "./types";

export type SpectrogramOptions = {
  columns?: number;
  fftSize?: number;
  maxFreq?: number;
  minDb?: number;
  maxDb?: number;
};

export type SpectrogramData = {
  columns: number;
  rows: number;
  /** Column-major dB values mapped to 0..1: values[column * rows + row]. */
  values: Float32Array;
  maxFreq: number;
  minFreq: number;
  sampleRate: number;
  fftSize: number;
  minDb: number;
  maxDb: number;
  durationSec: number;
};

export type BandEnergies = {
  lowDb: number;
  midDb: number;
  highDb: number;
};

const DEFAULT_COLUMNS = 180;
const DEFAULT_FFT = 1024;
const DEFAULT_MAX_FREQ = 8000;
const DEFAULT_MIN_DB = -70;
const DEFAULT_MAX_DB = 0;
const LOW_BAND_HZ = 400;
const HIGH_BAND_HZ = 3200;

function nextPowerOfTwo(value: number): number {
  let n = 1;
  while (n < value) n *= 2;
  return n;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface StftContext {
  data: Float32Array;
  frames: number;
  sampleRate: number;
  fftSize: number;
  columns: number;
  rows: number;
  maxFreq: number;
  minDb: number;
  maxDb: number;
  window: Float64Array;
  re: Float64Array;
  im: Float64Array;
  values: Float32Array;
}

function monoAverage(buffer: AudioBufferLike): Float32Array {
  const frames = Math.max(0, buffer.length);
  const out = new Float32Array(frames);
  const channels = Math.max(1, buffer.numberOfChannels);
  if (frames === 0) return out;
  if (channels === 1) {
    out.set(buffer.getChannelData(0));
    return out;
  }
  for (let c = 0; c < channels; c += 1) {
    const channel = buffer.getChannelData(c);
    for (let i = 0; i < frames; i += 1) out[i] += channel[i] ?? 0;
  }
  const inv = 1 / channels;
  for (let i = 0; i < frames; i += 1) out[i] *= inv;
  return out;
}

function createStftContext(buffer: AudioBufferLike, options: SpectrogramOptions): StftContext {
  const sampleRate = buffer.sampleRate > 0 ? buffer.sampleRate : 44100;
  const fftSize = nextPowerOfTwo(clamp(Math.floor(options.fftSize ?? DEFAULT_FFT), 128, 4096));
  const maxFreq = clamp(options.maxFreq ?? DEFAULT_MAX_FREQ, 500, sampleRate / 2);
  const columns = Math.max(1, Math.floor(options.columns ?? DEFAULT_COLUMNS));
  const rows = Math.max(1, Math.min(fftSize / 2 + 1, Math.floor((maxFreq * fftSize) / sampleRate) + 1));
  const minDb = options.minDb ?? DEFAULT_MIN_DB;
  const maxDb = options.maxDb ?? DEFAULT_MAX_DB;
  const data = monoAverage(buffer);
  const window = new Float64Array(fftSize);
  for (let i = 0; i < fftSize; i += 1) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / Math.max(1, fftSize - 1));
  }
  return {
    data,
    frames: data.length,
    sampleRate,
    fftSize,
    columns,
    rows,
    maxFreq,
    minDb,
    maxDb,
    window,
    re: new Float64Array(fftSize),
    im: new Float64Array(fftSize),
    values: new Float32Array(columns * rows),
  };
}

function fftInPlace(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  let j = 0;
  for (let i = 1; i < n; i += 1) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    const wLenRe = Math.cos(angle);
    const wLenIm = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < len / 2; k += 1) {
        const uRe = re[i + k];
        const uIm = im[i + k];
        const vRe = re[i + k + len / 2] * wRe - im[i + k + len / 2] * wIm;
        const vIm = re[i + k + len / 2] * wIm + im[i + k + len / 2] * wRe;
        re[i + k] = uRe + vRe;
        im[i + k] = uIm + vIm;
        re[i + k + len / 2] = uRe - vRe;
        im[i + k + len / 2] = uIm - vIm;
        const nextWRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nextWRe;
      }
    }
  }
}

function computeColumn(ctx: StftContext, column: number): void {
  const { data, frames, fftSize, columns, rows, minDb, maxDb, window, re, im, values } = ctx;
  const start =
    frames <= fftSize || columns === 1
      ? 0
      : Math.round((column * (frames - fftSize)) / (columns - 1));
  for (let i = 0; i < fftSize; i += 1) {
    const sample = start + i < frames ? data[start + i] : 0;
    re[i] = sample * window[i];
    im[i] = 0;
  }
  fftInPlace(re, im);
  const scale = 4 / fftSize; // Hann coherent gain 0.5 × two-sided DFT factor 2
  const range = maxDb - minDb;
  const offset = column * rows;
  for (let row = 0; row < rows; row += 1) {
    const magnitude = Math.hypot(re[row], im[row]) * scale;
    const db = 20 * Math.log10(Math.max(magnitude, 1e-8));
    values[offset + row] = clamp((db - minDb) / range, 0, 1);
  }
}

/** Wrap a mono Float32Array so STFT helpers can consume it like an AudioBuffer. */
export function samplesAsBuffer(samples: Float32Array, sampleRate: number): AudioBufferLike {
  return {
    length: samples.length,
    numberOfChannels: 1,
    sampleRate,
    duration: sampleRate > 0 ? samples.length / sampleRate : 0,
    getChannelData: () => samples,
  };
}

/** STFT directly from mono samples (used by the analysis worker). */
export function computeSpectrogramFromSamples(
  samples: Float32Array,
  sampleRate: number,
  options: SpectrogramOptions = {},
): SpectrogramData {
  return computeSpectrogram(samplesAsBuffer(samples, sampleRate), options);
}

function finalizeData(ctx: StftContext): SpectrogramData {
  return {
    columns: ctx.columns,
    rows: ctx.rows,
    values: ctx.values,
    maxFreq: ctx.maxFreq,
    minFreq: 0,
    sampleRate: ctx.sampleRate,
    fftSize: ctx.fftSize,
    minDb: ctx.minDb,
    maxDb: ctx.maxDb,
    durationSec: ctx.frames / ctx.sampleRate,
  };
}

/** Synchronous STFT (used by unit tests and small clips). */
export function computeSpectrogram(buffer: AudioBufferLike, options: SpectrogramOptions = {}): SpectrogramData {
  const ctx = createStftContext(buffer, options);
  for (let column = 0; column < ctx.columns; column += 1) computeColumn(ctx, column);
  return finalizeData(ctx);
}

/**
 * Column-batched STFT that yields to the event loop between batches so the
 * page stays responsive on low-end devices. Returns the same data as the sync
 * version.
 */
export async function computeSpectrogramAsync(
  buffer: AudioBufferLike,
  options: SpectrogramOptions = {},
  hooks: { batchSize?: number; onProgress?: (ratio: number) => void } = {},
): Promise<SpectrogramData> {
  const ctx = createStftContext(buffer, options);
  const batchSize = Math.max(1, hooks.batchSize ?? 12);
  for (let column = 0; column < ctx.columns; column += 1) {
    computeColumn(ctx, column);
    if ((column + 1) % batchSize === 0 && column + 1 < ctx.columns) {
      hooks.onProgress?.((column + 1) / ctx.columns);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  hooks.onProgress?.(1);
  return finalizeData(ctx);
}

function valueToPower(value: number, minDb: number, maxDb: number): number {
  const db = minDb + value * (maxDb - minDb);
  return Math.pow(10, db / 10);
}

/** Average power per broad band, relative to the original spectrum. */
export function compareBandEnergies(
  original: SpectrogramData,
  transformed: SpectrogramData,
): BandEnergies {
  const rows = Math.min(original.rows, transformed.rows);
  const binHz = original.sampleRate / original.fftSize;
  const lowEnd = Math.min(rows, Math.max(1, Math.round(LOW_BAND_HZ / binHz)));
  const midEnd = Math.min(rows, Math.max(lowEnd, Math.round(HIGH_BAND_HZ / binHz)));
  const sumBand = (data: SpectrogramData, from: number, to: number): number => {
    let sum = 0;
    let count = 0;
    for (let col = 0; col < data.columns; col += 1) {
      const offset = col * data.rows;
      for (let row = from; row < to; row += 1) {
        sum += valueToPower(data.values[offset + row], data.minDb, data.maxDb);
        count += 1;
      }
    }
    return count > 0 ? sum / count : 1e-12;
  };
  const ratioDb = (from: number, to: number): number => {
    const a = sumBand(original, from, to);
    const b = sumBand(transformed, from, to);
    return 10 * Math.log10(Math.max(b, 1e-12) / Math.max(a, 1e-12));
  };
  return {
    lowDb: ratioDb(0, lowEnd),
    midDb: ratioDb(lowEnd, midEnd),
    highDb: ratioDb(midEnd, rows),
  };
}

/** Plain-language summary of what changed in the frequency map. */
export type PitchSummary = {
  originalHz: number;
  resultHz: number;
};

export function describeSpectrumComparison(
  params: EffectParams,
  bands: BandEnergies,
  language: Language = "ko",
  pitch?: PitchSummary | null,
): string {
  const lowCut = bands.lowDb <= -2.5;
  const highCut = bands.highDb <= -2.5;
  const lowStrong = bands.lowDb <= -8;
  const highStrong = bands.highDb <= -8;
  const parts: string[] = [];

  if (language === "en") {
    if (lowCut && highCut) {
      parts.push(
        lowStrong && highStrong
          ? "Low and high frequencies are clearly reduced, leaving the middle band prominent."
          : "Low and high frequencies are slightly reduced, focusing on the middle band.",
      );
    } else if (highCut) {
      parts.push(`High frequencies are reduced (${highStrong ? "clearly" : "gently"}), for a softer tone.`);
    } else if (lowCut) {
      parts.push(`Low frequencies are reduced (${lowStrong ? "clearly" : "gently"}), for a lighter tone.`);
    } else {
      parts.push("The overall frequency balance is similar to the original.");
    }
    if (params.highpassHz > 0) parts.push(`The high-pass filter cuts below ${Math.round(params.highpassHz)}Hz.`);
    if (params.lowpassHz > 0) parts.push(`The low-pass filter cuts above ${Math.round(params.lowpassHz)}Hz.`);
    if (params.bandpassLowHz > 0 && params.bandpassHighHz > params.bandpassLowHz) {
      parts.push(`Only the ${Math.round(params.bandpassLowHz)}–${Math.round(params.bandpassHighHz)}Hz band is kept.`);
    }
    if (pitch && pitch.originalHz > 0 && pitch.resultHz > 0) {
      const o = Math.round(pitch.originalHz);
      const r = Math.round(pitch.resultHz);
      const ratio = pitch.resultHz / pitch.originalHz;
      if (Math.abs(ratio - 1) < 0.04) {
        parts.push(`Average pitch stays similar (${o}Hz → ${r}Hz).`);
      } else {
        parts.push(
          `Average pitch ${ratio > 1 ? "rises" : "falls"} from ${o}Hz to ${r}Hz (about ${ratio.toFixed(2)}×).`,
        );
      }
    }
    return parts.join(" ");
  }

  if (lowCut && highCut) {
    parts.push(
      lowStrong && highStrong
        ? "낮은 소리와 높은 소리가 모두 크게 줄어 중간 대역이 도드라져요."
        : "낮은 소리와 높은 소리가 조금씩 줄어 중간 대역에 집중돼요.",
    );
  } else if (highCut) {
    parts.push(`높은 소리가 ${highStrong ? "크게" : "조금"} 줄어 부드럽게 들려요.`);
  } else if (lowCut) {
    parts.push(`낮은 소리가 ${lowStrong ? "크게" : "조금"} 줄어 가볍게 들려요.`);
  } else {
    parts.push("전체 주파수 구성이 원본과 비슷해요.");
  }
  if (params.highpassHz > 0) parts.push(`하이패스 필터가 ${Math.round(params.highpassHz)}Hz 아래를 덜어내요.`);
  if (params.lowpassHz > 0) parts.push(`로우패스 필터가 ${Math.round(params.lowpassHz)}Hz 위를 줄여요.`);
  if (params.bandpassLowHz > 0 && params.bandpassHighHz > params.bandpassLowHz) {
    parts.push(`${Math.round(params.bandpassLowHz)}~${Math.round(params.bandpassHighHz)}Hz 밴드만 남겨요.`);
  }
  if (pitch && pitch.originalHz > 0 && pitch.resultHz > 0) {
    const o = Math.round(pitch.originalHz);
    const r = Math.round(pitch.resultHz);
    const ratio = pitch.resultHz / pitch.originalHz;
    if (Math.abs(ratio - 1) < 0.04) {
      parts.push(`평균 높이는 ${o}Hz에서 ${r}Hz로 비슷해요.`);
    } else {
      parts.push(
        `평균 높이는 ${o}Hz에서 ${r}Hz로 약 ${ratio.toFixed(2)}배 ${ratio > 1 ? "높아졌어요" : "낮아졌어요"}.`,
      );
    }
  }
  return parts.join(" ");
}
