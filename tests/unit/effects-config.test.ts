import { describe, expect, it } from "vitest";
import {
  CHORUS_EXTRA_GAIN,
  DISTORTION_POINTS,
  DISTORTION_POST_GAIN,
  makeDistortionCurve,
  makeEffectPlan,
  makeReverbImpulse,
} from "../../src/domain/effect-plan";
import { DEFAULT_EFFECT_PARAMS } from "../../src/domain/params";
import { CORE_PRESETS, PRESETS, getPreset } from "../../src/domain/presets";

describe("makeEffectPlan", () => {
  it("leaves a neutral default clip at its original length with no effect nodes", () => {
    const plan = makeEffectPlan(DEFAULT_EFFECT_PARAMS, 4, 44100);
    expect(plan.outputDurationSec).toBeCloseTo(4, 6);
    expect(plan.outputSamples).toBe(176400);
    expect(plan.filterStages).toEqual([]);
    expect(plan.useRobot).toBe(false);
    expect(plan.useEcho).toBe(false);
    expect(plan.useReverb).toBe(false);
    expect(plan.useChorus).toBe(false);
    expect(plan.useDistortion).toBe(false);
    expect(plan.finalVolume).toBe(1);
  });

  it("shortens chipmunk by 1/1.7 and adds only the 180Hz highpass", () => {
    const plan = makeEffectPlan(getPreset("chipmunk").params, 10, 44100);
    expect(plan.mainDurationSec).toBeCloseTo(10 / 1.7, 5);
    expect(plan.outputDurationSec).toBeCloseTo(10 / 1.7, 5);
    expect(plan.tailSec).toBe(0);
    expect(plan.filterStages).toEqual([{ type: "highpass", frequency: 180, q: 0.707 }]);
    expect(plan.useEcho).toBe(false);
  });

  it("lengthens giant, adds lowpass and a short echo tail", () => {
    const plan = makeEffectPlan(getPreset("giant").params, 10, 44100);
    expect(plan.mainDurationSec).toBeCloseTo(10 / 0.65, 5);
    expect(plan.filterStages).toEqual([{ type: "lowpass", frequency: 1200, q: 0.707 }]);
    expect(plan.useEcho).toBe(true);
    expect(plan.echoDelaySec).toBeCloseTo(0.04, 6);
    expect(plan.echoTailSec).toBeCloseTo(0.04 * (1 + 4 * 0.15), 6);
    expect(plan.outputDurationSec).toBeGreaterThan(15);
  });

  it("configures robot AM plus 500-2800Hz bandpass without touching rate", () => {
    const plan = makeEffectPlan(getPreset("robot").params, 5, 44100);
    expect(plan.rate).toBe(1);
    expect(plan.filterStages).toEqual([
      { type: "highpass", frequency: 500, q: 0.707 },
      { type: "lowpass", frequency: 2800, q: 0.707 },
    ]);
    expect(plan.useRobot).toBe(true);
    expect(plan.robotHz).toBe(45);
    expect(plan.robotBaseGain).toBeCloseTo(0.7, 6);
    expect(plan.robotModGain).toBeCloseTo(0.3, 6);
    expect(plan.useEcho).toBe(true);
    expect(plan.echoDelaySec).toBeCloseTo(0.025, 6);
    expect(plan.echoTailSec).toBeCloseTo(0.025 * (1 + 4 * 0.1), 6);
    expect(plan.filterStages.some((stage) => stage.type === "lowpass" && stage.frequency === 900)).toBe(false);
  });

  it("adds the cave's 280ms echo tail and lowpass", () => {
    const plan = makeEffectPlan(getPreset("cave").params, 5, 44100);
    expect(plan.filterStages).toEqual([{ type: "lowpass", frequency: 900, q: 0.707 }]);
    expect(plan.echoTailSec).toBeCloseTo(0.28 * (1 + 4 * 0.45), 6);
    expect(plan.outputDurationSec).toBeCloseTo(5 + plan.echoTailSec, 6);
    expect(plan.useReverb).toBe(false);
  });

  it("adds phone filters and 4096-point tanh distortion with 0.7 post gain", () => {
    const plan = makeEffectPlan(getPreset("phone").params, 3, 44100);
    expect(plan.filterStages).toEqual([
      { type: "highpass", frequency: 400, q: 0.707 },
      { type: "lowpass", frequency: 3200, q: 0.707 },
    ]);
    expect(plan.useDistortion).toBe(true);
    expect(plan.distortionPoints).toBe(DISTORTION_POINTS);
    expect(plan.distortionPoints).toBe(4096);
    expect(plan.distortionDrive).toBe(2.5);
    expect(plan.distortionPostGain).toBe(DISTORTION_POST_GAIN);
    expect(plan.distortionPostGain).toBe(0.7);
    expect(plan.useEcho).toBe(false);
  });

  it("models the extra effects: reverb, chorus detune and whisper gain", () => {
    const space = makeEffectPlan(getPreset("space").params, 5, 44100);
    expect(space.useReverb).toBe(true);
    expect(space.reverbTailSec).toBe(2.8);
    expect(space.impulseSamples).toBe(Math.round(2.8 * 44100));
    expect(space.useEcho).toBe(true);
    expect(space.outputDurationSec).toBeGreaterThan(5 / 0.92 + 2.8);

    const chorus = makeEffectPlan(getPreset("chorus").params, 5, 44100);
    expect(chorus.useChorus).toBe(true);
    expect(chorus.chorusVoices).toBe(2);
    expect(chorus.chorusCents).toBe(16);
    expect(chorus.slowFactor).toBeCloseTo(Math.pow(2, -16 / 1200), 8);
    expect(chorus.mainDurationSec).toBeGreaterThan(5);
    expect(chorus.chorusTailSec).toBeCloseTo(0.03, 6);
    expect(chorus.extraVoiceGain).toBeCloseTo(CHORUS_EXTRA_GAIN * 0.8, 6);

    const whisper = makeEffectPlan(getPreset("whisper").params, 5, 44100);
    expect(whisper.rate).toBe(1.02);
    expect(whisper.finalVolume).toBe(0.82);
    expect(whisper.filterStages.map((stage) => stage.type)).toEqual(["highpass", "lowpass"]);
  });

  it("clamps feedback to 0.7 even if called with raw params", () => {
    const plan = makeEffectPlan({ echoMix: 0.5, echoMs: 600, echoFeedback: 5 }, 1, 44100);
    expect(plan.echoFeedback).toBe(0.7);
    expect(plan.echoTailSec).toBeLessThanOrEqual(1.8);
    expect(plan.echoDelaySec).toBeCloseTo(0.6, 6);
  });

  it("produces a finite positive plan for every preset", () => {
    for (const preset of PRESETS) {
      const plan = makeEffectPlan(preset.params, 2.5, 44100);
      expect(Number.isFinite(plan.outputDurationSec)).toBe(true);
      expect(plan.outputDurationSec).toBeGreaterThan(0);
      expect(plan.outputSamples).toBe(Math.ceil(plan.outputDurationSec * 44100));
      expect(plan.outputSamples).toBeLessThan(44100 * 30);
    }
    for (const preset of CORE_PRESETS) {
      expect(makeEffectPlan(preset.params, 0, 44100).outputDurationSec).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("distortion curve and reverb impulse", () => {
  it("builds a 4096-point odd tanh curve mapped to [-1, 1]", () => {
    const curve = makeDistortionCurve(2.5);
    expect(curve).toBeInstanceOf(Float32Array);
    expect(curve).toHaveLength(4096);
    expect(curve[0]).toBeCloseTo(-1, 5);
    expect(curve[curve.length - 1]).toBeCloseTo(1, 5);
    expect(Math.abs(curve[Math.floor(curve.length / 2)])).toBeLessThan(1e-3);
    let previous = -Infinity;
    for (let i = 0; i < curve.length; i += 1) {
      expect(curve[i]).toBeGreaterThanOrEqual(previous - 1e-6);
      expect(curve[i]).toBeGreaterThanOrEqual(-1.0001);
      expect(curve[i]).toBeLessThanOrEqual(1.0001);
      previous = curve[i];
    }
    expect(makeDistortionCurve(1)[3072]).toBeGreaterThan(0);
    expect(makeDistortionCurve(1)[1024]).toBeLessThan(0);
  });

  it("generates deterministic impulse responses with the requested length", () => {
    const a = makeReverbImpulse(0.55, 44100);
    const b = makeReverbImpulse(0.55, 44100);
    expect(a).toHaveLength(Math.round(0.55 * 44100));
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Math.abs(a[0])).toBe(0);
    let energy = 0;
    for (const sample of a) {
      expect(Number.isFinite(sample)).toBe(true);
      energy += sample * sample;
    }
    expect(energy).toBeGreaterThan(0.1);
    expect(energy).toBeLessThan(a.length);
    expect(makeReverbImpulse(0.1, 8000)).toHaveLength(Math.round(0.2 * 8000));
    // Stereo variants use different seeds/taps so left and right decorrelate.
    const variant = makeReverbImpulse(0.55, 44100, 1);
    expect(variant).toHaveLength(a.length);
    expect(Array.from(variant)).not.toEqual(Array.from(a));
    expect(variant.every((value) => Number.isFinite(value))).toBe(true);
    // The impulse has a short pre-delay: both first samples and immediate taps are silent.
    expect(Math.abs(a[0])).toBe(0);
    expect(Math.abs(a[1])).toBe(0);
  });
});
