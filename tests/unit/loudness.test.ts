import { describe, expect, it } from "vitest";
import {
  LOUDNESS_TARGET_DB,
  activeRmsDb,
  finalizeEffectLevel,
  levelByLoudness,
  measureActiveRms,
} from "../../src/domain/loudness";
import { dbToLinear, peakOf } from "../../src/domain/peaks";
import { monoBuffer } from "./helpers";

describe("active RMS loudness", () => {
  it("returns 0 for empty and silent buffers and ignores silence blocks", () => {
    expect(measureActiveRms(monoBuffer([]))).toBe(0);
    expect(measureActiveRms(monoBuffer([0, 0, 0, 0]))).toBe(0);
    // 100ms silence + 200ms of 0.25-amplitude sine at 1kHz (sample rate 1000).
    const sr = 1000;
    const samples = new Float32Array(sr * 0.3);
    for (let i = sr * 0.1; i < samples.length; i += 1) {
      samples[i] = Math.sin((2 * Math.PI * 50 * i) / sr) * 0.25;
    }
    const rms = measureActiveRms(monoBuffer(samples, sr));
    expect(rms).toBeCloseTo(0.25 / Math.SQRT2, 2);
    expect(activeRmsDb(monoBuffer([0, 0]))).toBe(-Infinity);
  });

  it("brings active RMS to the target while keeping the -1dBFS peak ceiling", () => {
    const sr = 1000;
    const quiet = new Float32Array(sr * 0.5);
    for (let i = 0; i < quiet.length; i += 1) quiet[i] = Math.sin((2 * Math.PI * 200 * i) / sr) * 0.12;
    const buffer = monoBuffer(quiet, sr);
    levelByLoudness(buffer);
    expect(activeRmsDb(buffer)).toBeCloseTo(LOUDNESS_TARGET_DB, 0);
    expect(peakOf(buffer)).toBeLessThanOrEqual(dbToLinear(-1) + 1e-4);

    // A target higher than the peak ceiling allows must be limited to -1dBFS.
    const loud = monoBuffer(
      Array.from({ length: sr }, (_, i) => Math.sin((2 * Math.PI * 200 * i) / sr) * 0.5),
      sr,
    );
    levelByLoudness(loud, 0);
    expect(peakOf(loud)).toBeCloseTo(dbToLinear(-1), 3);
    expect(peakOf(loud)).toBeLessThanOrEqual(dbToLinear(-1) + 1e-6);
  });

  it("never amplifies a silent buffer and limits boosts", () => {
    const silent = monoBuffer([0, 0, 0, 0]);
    levelByLoudness(silent);
    expect(Array.from(silent.getChannelData(0))).toEqual([0, 0, 0, 0]);
    const tiny = monoBuffer([0.0001, -0.0001, 0.0001, -0.0001], 200);
    levelByLoudness(tiny);
    expect(peakOf(tiny)).toBeLessThanOrEqual(dbToLinear(-1));
  });

  it("finalizeEffectLevel switches between loudness matching and peak normalisation", () => {
    const sr = 1000;
    const samples = Array.from({ length: sr / 2 }, (_, i) => Math.sin((2 * Math.PI * 180 * i) / sr) * 0.2);
    const auto = finalizeEffectLevel(monoBuffer(samples, sr), true);
    expect(activeRmsDb(auto)).toBeCloseTo(-15, 0);
    expect(peakOf(auto)).toBeLessThanOrEqual(dbToLinear(-1) + 1e-4);

    const legacy = finalizeEffectLevel(monoBuffer(samples, sr), false);
    expect(peakOf(legacy)).toBeCloseTo(dbToLinear(-1), 3);

    const silent = finalizeEffectLevel(monoBuffer([0, 0, 0, 0]), true);
    expect(Array.from(silent.getChannelData(0))).toEqual([0, 0, 0, 0]);
  });
});
