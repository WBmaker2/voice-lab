import type { EffectParams } from "./types";
import { clampParams } from "./params";

export type FilterStage = {
  type: "highpass" | "lowpass";
  frequency: number;
  q: number;
};

export type EffectPlan = {
  params: EffectParams;
  sourceDurationSec: number;
  sampleRate: number;
  rate: number;
  slowFactor: number;
  mainDurationSec: number;
  echoTailSec: number;
  reverbTailSec: number;
  chorusTailSec: number;
  tailSec: number;
  outputDurationSec: number;
  outputSamples: number;
  filterStages: FilterStage[];
  useDistortion: boolean;
  distortionPoints: number;
  distortionDrive: number;
  distortionPostGain: number;
  useRobot: boolean;
  robotHz: number;
  robotBaseGain: number;
  robotModGain: number;
  useEcho: boolean;
  echoDelaySec: number;
  echoFeedback: number;
  echoWetGain: number;
  useReverb: boolean;
  reverbSec: number;
  reverbWetGain: number;
  impulseSamples: number;
  useChorus: boolean;
  chorusVoices: number;
  chorusCents: number;
  extraVoiceGain: number;
  finalVolume: number;
};

export const CHORUS_EXTRA_GAIN = 0.55;
export const DISTORTION_POST_GAIN = 0.7;
export const DISTORTION_POINTS = 4096;
export const MAX_ECHO_TAIL_SEC = 1.8;

/**
 * Pure description of the effect graph and its render length. Keeping this
 * free of Web Audio objects lets unit tests lock down every clamp and tail rule.
 */
export function makeEffectPlan(
  inputParams: Partial<EffectParams>,
  sourceDurationSec: number,
  sampleRate = 44100,
): EffectPlan {
  const p = clampParams(inputParams);
  const safeDuration = Number.isFinite(sourceDurationSec) && sourceDurationSec > 0 ? sourceDurationSec : 0;
  const safeSampleRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;

  const rate = p.rate;
  const useChorus = p.chorusMix > 0 && p.chorusCents > 0;
  const slowFactor = useChorus ? Math.pow(2, -p.chorusCents / 1200) : 1;
  const mainDurationSec = safeDuration / (rate * slowFactor);

  const useEcho = p.echoMix > 0;
  const echoDelaySec = p.echoMs / 1000;
  const echoFeedback = Math.min(0.7, Math.max(0, p.echoFeedback));
  const echoTailSec = useEcho ? Math.min(echoDelaySec * (1 + 4 * echoFeedback), MAX_ECHO_TAIL_SEC) : 0;

  const useReverb = p.reverbMix > 0;
  const reverbSec = Math.min(4, Math.max(0.2, p.reverbSec));
  const reverbTailSec = useReverb ? reverbSec : 0;

  // Detuned chorus voices pass through short modulated delays (max ~22ms),
  // so reserve 30ms to keep their tails from being clipped.
  const chorusTailSec = useChorus ? 0.03 : 0;
  const tailSec = echoTailSec + reverbTailSec + chorusTailSec;
  const outputDurationSec = mainDurationSec + tailSec;
  const outputSamples = Math.max(1, Math.ceil(outputDurationSec * safeSampleRate));

  const filterStages: FilterStage[] = [];
  const q = 0.707;
  if (p.highpassHz > 0) {
    filterStages.push({ type: "highpass", frequency: Math.min(20000, p.highpassHz), q });
  }
  const useBandpass = p.bandpassLowHz > 0 && p.bandpassHighHz > p.bandpassLowHz;
  if (useBandpass) {
    filterStages.push({ type: "highpass", frequency: p.bandpassLowHz, q });
    filterStages.push({ type: "lowpass", frequency: p.bandpassHighHz, q });
  }
  if (p.lowpassHz > 0) {
    filterStages.push({ type: "lowpass", frequency: Math.min(20000, p.lowpassHz), q });
  }

  const useRobot = p.robotMix > 0;
  const robotHz = p.robotHz;
  // Base 1 - mix/2 plus oscillator gain mix/2 keeps the voice audible while
  // adding a clear 30-80Hz amplitude wobble.
  const robotBaseGain = 1 - p.robotMix / 2;
  const robotModGain = p.robotMix / 2;

  return {
    params: p,
    sourceDurationSec: safeDuration,
    sampleRate: safeSampleRate,
    rate,
    slowFactor,
    mainDurationSec,
    echoTailSec,
    reverbTailSec,
    chorusTailSec,
    tailSec,
    outputDurationSec,
    outputSamples,
    filterStages,
    useDistortion: p.drive > 0,
    distortionPoints: DISTORTION_POINTS,
    distortionDrive: p.drive,
    distortionPostGain: DISTORTION_POST_GAIN,
    useRobot,
    robotHz,
    robotBaseGain,
    robotModGain,
    useEcho,
    echoDelaySec,
    echoFeedback,
    echoWetGain: useEcho ? p.echoMix : 0,
    useReverb,
    reverbSec,
    reverbWetGain: useReverb ? p.reverbMix : 0,
    impulseSamples: useReverb ? Math.max(1, Math.round(reverbSec * safeSampleRate)) : 0,
    useChorus,
    chorusVoices: useChorus ? 2 : 0,
    chorusCents: p.chorusCents,
    extraVoiceGain: useChorus ? CHORUS_EXTRA_GAIN * p.chorusMix : 0,
    finalVolume: p.volume,
  };
}

/** tanh soft-clipping curve normalised to [-1, 1]. 4096 points by default. */
export function makeDistortionCurve(drive: number, points = DISTORTION_POINTS): Float32Array<ArrayBuffer> {
  const safeDrive = Math.min(5, Math.max(1, Number.isFinite(drive) ? drive : 1));
  const length = Math.max(2, Math.floor(points));
  const curve = new Float32Array(new ArrayBuffer(length * 4));
  const denominator = Math.tanh(safeDrive);
  for (let i = 0; i < length; i += 1) {
    const x = (i / (length - 1)) * 2 - 1;
    curve[i] = denominator === 0 ? 0 : Math.tanh(safeDrive * x) / denominator;
  }
  return curve;
}

/**
 * Deterministic exponentially decaying noise impulse. A fixed PRNG seed keeps
 * renders identical between runs and avoids storing any audio asset.
 */
export function makeReverbImpulse(seconds: number, sampleRate: number): Float32Array<ArrayBuffer> {
  const safeSec = Math.min(4, Math.max(0.2, Number.isFinite(seconds) ? seconds : 1.5));
  const length = Math.max(1, Math.round(safeSec * sampleRate));
  const impulse = new Float32Array(new ArrayBuffer(length * 4));
  let state = 0x2f6e2b1;
  const startOffset = Math.min(length - 1, Math.round(0.006 * sampleRate));
  for (let i = 0; i < length; i += 1) {
    // xorshift32 deterministic noise in [-1, 1]
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    const noise = (state / 0xffffffff) * 2 - 1;
    const t = i / Math.max(1, length - 1);
    const rise = i < startOffset ? i / Math.max(1, startOffset) : 1;
    const decay = Math.pow(1 - t, 2.4) * Math.exp(-4.2 * t);
    impulse[i] = noise * rise * decay;
  }
  return impulse;
}
