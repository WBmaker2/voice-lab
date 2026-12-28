import { describe, expect, it } from "vitest";
import {
  applyGain,
  computePeaks,
  dbToLinear,
  isTooQuiet,
  normalizePeak,
  peakOf,
} from "../../src/domain/peaks";
import { FakeAudioBuffer, fakeBuffer, monoBuffer } from "./helpers";

describe("computePeaks", () => {
  it("returns the requested number of buckets within [-1, 1]", () => {
    const samples = new Float32Array(1000);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.sin(i / 17) * 0.8;
    const { min, max } = computePeaks(monoBuffer(samples), 48);
    expect(min).toBeInstanceOf(Float32Array);
    expect(max).toBeInstanceOf(Float32Array);
    expect(min).toHaveLength(48);
    expect(max).toHaveLength(48);
    for (let i = 0; i < 48; i += 1) {
      expect(min[i]).toBeLessThanOrEqual(max[i]);
      expect(min[i]).toBeGreaterThanOrEqual(-1);
      expect(max[i]).toBeLessThanOrEqual(1);
    }
    expect(Math.max(...max)).toBeGreaterThan(0.7);
    expect(Math.min(...min)).toBeLessThan(-0.7);
  });

  it("handles an empty buffer without throwing", () => {
    const { min, max } = computePeaks(monoBuffer([]), 240);
    expect(min).toHaveLength(240);
    expect(max).toHaveLength(240);
    expect(Array.from(min).every((v) => v === 0)).toBe(true);
    expect(Array.from(max).every((v) => v === 0)).toBe(true);
  });

  it("handles one sample and buffers shorter than the bucket count", () => {
    const one = computePeaks(monoBuffer([0.5]), 240);
    expect(one.min).toHaveLength(240);
    expect(one.max).toHaveLength(240);
    for (let i = 0; i < 240; i += 1) {
      expect(one.min[i]).toBeCloseTo(0.5, 6);
      expect(one.max[i]).toBeCloseTo(0.5, 6);
    }
    const short = computePeaks(monoBuffer([-0.25, 0.75]), 8);
    expect(short.max).toHaveLength(8);
    expect(Math.max(...short.max)).toBeCloseTo(0.75, 6);
    expect(Math.min(...short.min)).toBeCloseTo(-0.25, 6);
  });

  it("downmixes stereo channels by averaging and clamps extreme values", () => {
    const stereo = fakeBuffer([
      [1, 0.5],
      [-1, 0.5],
    ]);
    const { min, max } = computePeaks(stereo, 2);
    expect(Array.from(min)).toEqual([0, 0.5]);
    expect(Array.from(max)).toEqual([0, 0.5]);

    const extreme = fakeBuffer([[2, -2, 0.2]]);
    const peaks = computePeaks(extreme, 3);
    for (let i = 0; i < 3; i += 1) {
      expect(peaks.min[i]).toBeGreaterThanOrEqual(-1);
      expect(peaks.max[i]).toBeLessThanOrEqual(1);
    }
    expect(peaks.max).toContain(1);
    expect(peaks.min).toContain(-1);
  });

  it("defaults to 240 buckets and tolerates invalid bucket counts", () => {
    const { min } = computePeaks(monoBuffer([0.1, 0.2, 0.3]));
    expect(min).toHaveLength(240);
    expect(computePeaks(monoBuffer([0.1, 0.2]), 0).min).toHaveLength(1);
    expect(computePeaks(monoBuffer([0.1, 0.2]), Number.NaN).min).toHaveLength(240);
  });
});

describe("normalizePeak, peakOf and gain helpers", () => {
  it("normalises to -1dBFS by default", () => {
    const buffer = monoBuffer([0.25, -0.5, 0.1]);
    const result = normalizePeak(buffer, -1);
    expect(result).toBe(buffer);
    expect(peakOf(buffer)).toBeCloseTo(dbToLinear(-1), 6);
    expect(peakOf(buffer)).toBeCloseTo(0.891251, 5);
    expect(buffer.getChannelData(0)[0]).toBeCloseTo(0.445625, 5);
  });

  it("leaves silent buffers untouched and never produces NaN", () => {
    const silent = monoBuffer([0, 0, 0]);
    normalizePeak(silent, -1);
    expect(Array.from(silent.getChannelData(0))).toEqual([0, 0, 0]);
    expect(Number.isNaN(peakOf(silent))).toBe(false);
    expect(isTooQuiet(silent)).toBe(true);
  });

  it("amplifies already-quiet buffers up to the target", () => {
    const quiet = monoBuffer([0.001, -0.002, 0.0005]);
    normalizePeak(quiet, -1);
    expect(peakOf(quiet)).toBeCloseTo(0.891251, 5);
    expect(quiet.getChannelData(0)[1]).toBeLessThan(0);

    const custom = normalizePeak(monoBuffer([0.2, -0.1]), -6);
    expect(peakOf(custom)).toBeCloseTo(dbToLinear(-6), 6);
  });

  it("scales every channel and reports quiet buffers correctly", () => {
    const stereo = fakeBuffer([
      [0.5, -0.25],
      [0.1, -0.1],
    ]);
    expect(peakOf(stereo)).toBeCloseTo(0.5, 6);
    applyGain(stereo, 0.5);
    expect(peakOf(stereo)).toBeCloseTo(0.25, 6);
    normalizePeak(stereo, -1);
    expect(peakOf(stereo)).toBeCloseTo(0.891251, 5);
    expect(Array.from(stereo.getChannelData(1))).toEqual(
      Array.from(stereo.getChannelData(0)).map((_, i) => stereo.getChannelData(1)[i]),
    );

    const quiet = new FakeAudioBuffer({ length: 10, sampleRate: 44100, channels: [new Float32Array(10)] });
    expect(isTooQuiet(quiet as unknown as AudioBuffer, 0.001)).toBe(true);
    expect(isTooQuiet(monoBuffer([0.001]), 0.001)).toBe(false);
  });
});
