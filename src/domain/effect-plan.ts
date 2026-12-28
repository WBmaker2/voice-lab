import type { EffectParams } from "./types";
import { clampParams } from "./params";

export type FilterStage = {
  type: "highpass" | "lowpass" | "lowshelf" | "highshelf" | "peaking";
  frequency: number;
  q: number;
  /** Gain in dB for shelf/peaking stages. */
  gain?: number;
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
  useBody: boolean;
  bodyShift: number;
  usePitchShift: boolean;
  pitchShift: number;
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
  // Body/formant resonance: negative values enlarge the body (warmer, heavier),
  // positive values shrink it (thinner, lighter). Three gentle biquads keep the
  // speech intelligible while changing the perceived size of the speaker.
  const useBody = Math.abs(p.bodyShift) >= 0.02;
  if (useBody) {
    filterStages.push({ type: "lowshelf", frequency: 280, q, gain: -p.bodyShift * 6 });
    filterStages.push({ type: "peaking", frequency: 900, q: 0.9, gain: p.bodyShift * 2.5 });
    filterStages.push({ type: "highshelf", frequency: 2600, q, gain: p.bodyShift * 5 });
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
    useBody,
    bodyShift: p.bodyShift,
    usePitchShift: Math.abs(p.pitchShift) >= 0.05,
    pitchShift: p.pitchShift,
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
 * Deterministic room impulse with pre-delay, a few early reflections and a
 * progressively darkening noise tail (high frequencies decay faster than low
 * frequencies, like a real room). `variant` shuffles the seed/early taps so a
 * stereo reverb can use two slightly different impulses.
 */
export function makeReverbImpulse(
  seconds: number,
  sampleRate: number,
  variant = 0,
): Float32Array<ArrayBuffer> {
  const safeSec = Math.min(4, Math.max(0.2, Number.isFinite(seconds) ? seconds : 1.5));
  const sr = Math.max(1, sampleRate);
  const length = Math.max(1, Math.round(safeSec * sr));
  const impulse = new Float32Array(new ArrayBuffer(length * 4));
  const safeVariant = Math.max(0, Math.floor(variant));
  let state = (0x2f6e2b1 ^ (safeVariant * 0x9e3779b1)) >>> 0 || 0x2f6e2b1;
  const preDelaySec = 0.006 + safeVariant * 0.0023;
  const startOffset = Math.min(length - 1, Math.round(preDelaySec * sr));

  // Early reflections: four short, discrete bounces with alternating signs.
  const tapScale = safeVariant % 2 === 0 ? 1 : 1.09;
  const tapOffsets = [0.011, 0.021, 0.034, 0.049].map((tap) => tap * tapScale);
  const tapAmplitudes = [0.34, -0.26, 0.19, -0.14];
  if (safeVariant % 2 === 1) {
    tapAmplitudes.reverse();
  }
  for (let t = 0; t < tapOffsets.length; t += 1) {
    const index = startOffset + Math.round(tapOffsets[t] * sr);
    if (index < length) impulse[index] += tapAmplitudes[t];
  }

  // Filtered noise tail. The one-pole low-pass cutoff falls over time so the
  // tail loses its hiss as it decays.
  const tailLength = Math.max(1, length - startOffset);
  const fadeInFrames = Math.max(1, Math.min(tailLength, Math.round(0.012 * sr)));
  let lowpass = 0;
  const baseCutoff = safeVariant % 2 === 0 ? 6200 : 5600;
  for (let i = startOffset; i < length; i += 1) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    const noise = (state / 0xffffffff) * 2 - 1;
    const local = (i - startOffset) / Math.max(1, tailLength - 1);
    const cutoff = 1300 + (baseCutoff - 1300) * Math.pow(1 - local, 1.6);
    const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / sr);
    lowpass += alpha * (noise - lowpass);
    const rise = Math.min(1, (i - startOffset + 1) / fadeInFrames);
    const t = i / Math.max(1, length - 1);
    const decay = Math.pow(1 - t, 2.35) * Math.exp(-3.4 * t);
    impulse[i] += lowpass * rise * decay * 0.92;
  }
  return impulse;
}
