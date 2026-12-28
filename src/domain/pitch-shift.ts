/**
 * Offline granular (OLA) pitch shifter. It time-stretches each channel with
 * overlapping Hann grains, then resamples the stretched signal at the exact
 * pitch ratio while keeping the original frame count. This changes pitch
 * independently of duration and is intentionally dependency-free.
 */
function hann(index: number, length: number): number {
  if (length <= 1) return 1;
  return 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (length - 1));
}

function shiftChannel(input: Float32Array, sampleRate: number, semitones: number): Float32Array {
  const n = input.length;
  const out = new Float32Array(n);
  const ratio = Math.pow(2, semitones / 12);
  if (n < 256 || !Number.isFinite(ratio) || Math.abs(ratio - 1) < 1e-4) {
    out.set(input);
    return out;
  }

  // Grain size ~60ms, shortened for very short clips so at least a few grains fit.
  let w = Math.min(Math.round(sampleRate * 0.06), 2 * Math.floor(n / 4));
  w = Math.max(64, w - (w % 2));
  const hopOut = w / 2;
  // Time-stretch factor equals the pitch ratio: grains read the input at hopOut/ratio
  // while being placed every hopOut output samples.
  const hopIn = hopOut / ratio;
  const grainCount = Math.max(1, Math.ceil((n - w) / hopIn) + 1);
  const stretchedLength = Math.ceil((grainCount - 1) * hopOut + w);
  const stretched = new Float32Array(stretchedLength);

  for (let g = 0; g < grainCount; g += 1) {
    const inPos = g * hopIn;
    const outPos = g * hopOut;
    const start = Math.floor(inPos);
    const frac = inPos - start;
    const maxOut = Math.min(w, stretchedLength - outPos);
    for (let i = 0; i < maxOut; i += 1) {
      const srcPos = start + i + frac;
      const i0 = Math.floor(srcPos);
      if (i0 >= n) break;
      const i1 = Math.min(n - 1, i0 + 1);
      const sample = input[i0] + (input[i1] - input[i0]) * (srcPos - i0);
      stretched[outPos + i] += sample * hann(i, w);
    }
  }

  // Read the stretched copy at the exact pitch ratio; crop/pad to the original length.
  for (let i = 0; i < n; i += 1) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    if (i0 >= stretchedLength) break;
    const i1 = Math.min(stretchedLength - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = stretched[i0] + (stretched[i1] - stretched[i0]) * frac;
  }
  return out;
}

/** Shift pitch by `semitones` while keeping each channel's sample count. */
export function pitchShiftChannels(
  channels: Float32Array[],
  sampleRate: number,
  semitones: number,
): Float32Array[] {
  if (!Number.isFinite(semitones) || Math.abs(semitones) < 0.05) {
    return channels.map((channel) => new Float32Array(channel));
  }
  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
  return channels.map((channel) => shiftChannel(channel, safeRate, semitones));
}
