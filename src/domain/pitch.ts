export type PitchTrack = {
  /** Time (seconds) of each analysis frame centre. */
  times: Float32Array;
  /** Estimated fundamental frequency per frame; 0 means unvoiced / silence. */
  hz: Float32Array;
  /** Median and mean of the voiced frames (0 when nothing is voiced). */
  medianHz: number;
  meanHz: number;
  /** Share of frames that produced a voiced pitch estimate. */
  voicedRatio: number;
  sampleRate: number;
};

export type PitchOptions = {
  frames?: number;
  minHz?: number;
  maxHz?: number;
  threshold?: number;
};

/**
 * Lightweight autocorrelation pitch tracker for visual feedback. It downsamples
 * to ~11kHz, analyses 60ms frames, and picks the first strong local maximum so
 * tenors/sopranos do not collapse to a sub-octave. Good for display and for
 * verifying the beta pitch shifter, not a studio-grade pitch detector.
 */
export function estimatePitchTrack(
  samples: Float32Array,
  sampleRate: number,
  options: PitchOptions = {},
): PitchTrack {
  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
  const frames = Math.max(1, Math.min(96, Math.floor(options.frames ?? 48)));
  const minHz = Math.max(50, options.minHz ?? 70);
  const maxHz = Math.min(1600, Math.max(minHz + 10, options.maxHz ?? 1000));
  const threshold = Math.max(0.2, Math.min(0.95, options.threshold ?? 0.42));

  const times = new Float32Array(frames);
  const hz = new Float32Array(frames);
  if (!samples || samples.length < 64) {
    return { times, hz, medianHz: 0, meanHz: 0, voicedRatio: 0, sampleRate: safeRate };
  }

  // Downsample by simple block averaging to around 11kHz.
  const factor = Math.max(1, Math.floor(safeRate / 11025));
  const dsRate = safeRate / factor;
  const dsLen = Math.floor(samples.length / factor);
  const ds = new Float32Array(dsLen);
  for (let i = 0; i < dsLen; i += 1) {
    let sum = 0;
    const base = i * factor;
    for (let j = 0; j < factor; j += 1) sum += samples[base + j];
    ds[i] = sum / factor;
  }

  const win = Math.max(64, Math.min(dsLen, Math.round(dsRate * 0.06)));
  const lagMin = Math.max(2, Math.floor(dsRate / maxHz));
  const lagMax = Math.min(win - 2, Math.ceil(dsRate / minHz));
  if (lagMax <= lagMin + 1) {
    return { times, hz, medianHz: 0, meanHz: 0, voicedRatio: 0, sampleRate: safeRate };
  }

  const buffer = new Float32Array(win);
  const scores = new Float32Array(lagMax + 2);
  const voiced: number[] = [];

  for (let f = 0; f < frames; f += 1) {
    const start = frames === 1 ? Math.max(0, Math.floor((dsLen - win) / 2)) : Math.floor(((dsLen - win) * f) / (frames - 1));
    const safeStart = Math.max(0, Math.min(dsLen - win, start));
    times[f] = (safeStart * factor + (win * factor) / 2) / safeRate;
    let peak = 0;
    let energy = 0;
    for (let i = 0; i < win; i += 1) {
      const value = ds[safeStart + i];
      // Gentle Hann window suppresses edge discontinuities.
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (win - 1));
      buffer[i] = value * w;
      const abs = Math.abs(buffer[i]);
      if (abs > peak) peak = abs;
      energy += buffer[i] * buffer[i];
    }
    if (peak < 0.008 || energy <= 1e-9) {
      hz[f] = 0;
      continue;
    }

    let best = -1;
    let bestLag = 0;
    for (let lag = lagMin; lag <= lagMax; lag += 1) {
      let corr = 0;
      let lagEnergy = 0;
      const limit = win - lag;
      for (let i = 0; i < limit; i += 1) {
        const a = buffer[i];
        const b = buffer[i + lag];
        corr += a * b;
        lagEnergy += b * b;
      }
      const denom = Math.sqrt(energy * lagEnergy);
      const score = denom > 1e-9 ? corr / denom : 0;
      scores[lag] = score;
      if (score > best) {
        best = score;
        bestLag = lag;
      }
    }
    if (best < threshold) {
      hz[f] = 0;
      continue;
    }
    // Prefer the first local maximum close to the global best to avoid sub-octave errors.
    const target = Math.max(threshold, best * 0.9);
    let chosen = bestLag;
    for (let lag = lagMin + 1; lag < lagMax; lag += 1) {
      const score = scores[lag];
      if (score >= target && score >= scores[lag - 1] && score >= scores[lag + 1]) {
        chosen = lag;
        break;
      }
    }
    // Parabolic interpolation around the chosen lag.
    const a = scores[chosen - 1] ?? scores[chosen];
    const b = scores[chosen];
    const c = scores[chosen + 1] ?? scores[chosen];
    const denom = a - 2 * b + c;
    const shift = Math.abs(denom) > 1e-9 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denom)) : 0;
    const refinedLag = chosen + shift;
    if (refinedLag > 0) {
      const value = dsRate / refinedLag;
      if (value >= minHz && value <= maxHz) {
        hz[f] = value;
        voiced.push(value);
      }
    }
  }

  if (voiced.length === 0) {
    return { times, hz, medianHz: 0, meanHz: 0, voicedRatio: 0, sampleRate: safeRate };
  }
  voiced.sort((x, y) => x - y);
  const mid = Math.floor(voiced.length / 2);
  const medianHz = voiced.length % 2 === 1 ? voiced[mid] : (voiced[mid - 1] + voiced[mid]) / 2;
  const meanHz = voiced.reduce((sum, value) => sum + value, 0) / voiced.length;
  return { times, hz, medianHz, meanHz, voicedRatio: voiced.length / frames, sampleRate: safeRate };
}

/** Extract mono samples from an AudioBuffer-like object without allocating when mono. */
export function monoPcmFromBuffer(buffer: AudioBuffer): Float32Array {
  if (buffer.numberOfChannels <= 1) return buffer.getChannelData(0);
  const frames = buffer.length;
  const out = new Float32Array(frames);
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < frames; i += 1) out[i] += data[i];
  }
  const scale = 1 / buffer.numberOfChannels;
  for (let i = 0; i < frames; i += 1) out[i] *= scale;
  return out;
}
