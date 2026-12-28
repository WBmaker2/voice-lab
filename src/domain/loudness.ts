import { applyGain, dbToLinear, normalizePeak, peakOf, type AudioBufferLike } from "./peaks";

export const LOUDNESS_TARGET_DB = -15;
export const LOUDNESS_GATE_DB = -50;
export const MAX_LOUDNESS_BOOST_DB = 12;
export const PEAK_CEILING_DB = -1;

/**
 * Active RMS: split the buffer into 20ms blocks, ignore blocks quieter than
 * -50dBFS, then average the energy of the remaining blocks across channels.
 * This approximates perceived level better than a raw peak and ignores long
 * silence before/after a take.
 */
export function measureActiveRms(buffer: AudioBufferLike, sampleRate?: number): number {
  const channels = Math.max(1, buffer.numberOfChannels);
  const sr = sampleRate && sampleRate > 0 ? sampleRate : buffer.sampleRate || 44100;
  const frames = buffer.length;
  if (frames <= 0) return 0;
  const block = Math.max(1, Math.round(sr * 0.02));
  const gate = dbToLinear(LOUDNESS_GATE_DB);
  const gateEnergy = gate * gate;
  const data: Float32Array[] = [];
  for (let c = 0; c < channels; c += 1) data.push(buffer.getChannelData(c));
  let activeEnergy = 0;
  let activeBlocks = 0;
  for (let start = 0; start < frames; start += block) {
    const end = Math.min(frames, start + block);
    let energy = 0;
    let count = 0;
    for (let c = 0; c < channels; c += 1) {
      const channel = data[c];
      for (let i = start; i < end; i += 1) {
        const value = channel[i] ?? 0;
        energy += value * value;
        count += 1;
      }
    }
    const mean = count > 0 ? energy / count : 0;
    if (mean >= gateEnergy) {
      activeEnergy += mean;
      activeBlocks += 1;
    }
  }
  if (activeBlocks === 0) return 0;
  return Math.sqrt(activeEnergy / activeBlocks);
}

export function activeRmsDb(buffer: AudioBufferLike): number {
  const rms = measureActiveRms(buffer);
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
}

/**
 * Loudness-match a rendered buffer in place:
 *  - target active RMS = -15dBFS, boost limited to +12dB
 *  - never exceed the -1dBFS peak ceiling (attenuate further when needed)
 *  - silent buffers are left alone
 */
export function levelByLoudness<T extends AudioBufferLike>(
  buffer: T,
  targetDb = LOUDNESS_TARGET_DB,
  maxBoostDb = MAX_LOUDNESS_BOOST_DB,
  ceilingDb = PEAK_CEILING_DB,
): T {
  const rms = measureActiveRms(buffer);
  if (rms <= 0) return buffer;
  const peak = peakOf(buffer);
  if (peak <= 0) return buffer;
  const ceiling = dbToLinear(ceilingDb);
  let gain = Math.min(dbToLinear(targetDb) / rms, dbToLinear(maxBoostDb));
  if (peak * gain > ceiling) gain = ceiling / peak;
  if (Number.isFinite(gain) && gain > 0) applyGain(buffer, gain);
  return buffer;
}

/**
 * Final output stage shared by the effect renderer.
 * autoLevel=true  -> loudness matching with a peak ceiling (falls back to simple
 *                    attenuation when the buffer has no active signal).
 * autoLevel=false -> legacy peak normalisation to -1dBFS.
 */
export function finalizeEffectLevel<T extends AudioBufferLike>(buffer: T, autoLevel: boolean): T {
  if (!autoLevel) return normalizePeak(buffer, PEAK_CEILING_DB);
  const peak = peakOf(buffer);
  const ceiling = dbToLinear(PEAK_CEILING_DB);
  if (peak > ceiling) applyGain(buffer, ceiling / peak);
  if (peak <= 0) return buffer;
  return levelByLoudness(buffer, LOUDNESS_TARGET_DB, MAX_LOUDNESS_BOOST_DB, PEAK_CEILING_DB);
}
