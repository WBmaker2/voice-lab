import { describe, expect, it } from "vitest";
import { DUO_GAP_SEC, DUO_MAX_SEC, concatBuffers } from "../../src/domain/concat";
import { FakeAudioBuffer, fakeBuffer } from "./helpers";

function factory(length: number, sampleRate: number): FakeAudioBuffer {
  return new FakeAudioBuffer({ length, numberOfChannels: 1, sampleRate });
}

describe("concatBuffers (dialogue scene)", () => {
  it("joins two clips with a silent 0.35s gap at the requested sample rate", () => {
    const a = fakeBuffer([Array(100).fill(0.5)], 100);
    const b = fakeBuffer([Array(100).fill(-0.25)], 100);
    const result = concatBuffers([a, b], { createBuffer: factory, gapSec: DUO_GAP_SEC, sampleRate: 100 });
    expect(result.rawDurationSec).toBeCloseTo(2.35, 6);
    expect(result.durationSec).toBeCloseTo(2.35, 6);
    expect(result.trimmed).toBe(false);
    expect(result.gapSec).toBe(0.35);
    const out = result.buffer.getChannelData(0);
    expect(out).toHaveLength(235);
    expect(out[0]).toBeCloseTo(0.5, 6);
    expect(out[99]).toBeCloseTo(0.5, 6);
    expect(out[100]).toBe(0);
    expect(out[134]).toBe(0);
    expect(out[135]).toBeCloseTo(-0.25, 6);
    expect(out[234]).toBeCloseTo(-0.25, 6);
  });

  it("trims to 20 seconds by default and reports that it trimmed", () => {
    const tenSecAt100 = fakeBuffer([new Float32Array(1000).fill(0.4)], 100);
    const result = concatBuffers([tenSecAt100, tenSecAt100, tenSecAt100], {
      createBuffer: factory,
      sampleRate: 100,
    });
    expect(DUO_MAX_SEC).toBe(20);
    expect(result.rawDurationSec).toBeGreaterThan(30);
    expect(result.trimmed).toBe(true);
    expect(result.durationSec).toBeCloseTo(20, 6);
    expect(result.buffer.length).toBe(2000);
  });

  it("does not report trimming when the result lands exactly on the limit", () => {
    const five = fakeBuffer([new Float32Array(500).fill(0.2)], 100);
    const six = fakeBuffer([new Float32Array(600).fill(0.1)], 100);
    const result = concatBuffers([five, six, five], { createBuffer: factory, maxSec: 14.35 });
    expect(result.rawDurationSec).toBeCloseTo(16 + 2 * 0.35, 6);
    expect(result.trimmed).toBe(true);
    const exact = concatBuffers([five, six, five], { createBuffer: factory, maxSec: result.rawDurationSec });
    expect(exact.trimmed).toBe(false);
    expect(exact.durationSec).toBeCloseTo(16.7, 6);
  });

  it("resamples and downmixes inputs whose sample rate or channel count differs", () => {
    const stereoAt200 = fakeBuffer(
      [
        Array.from({ length: 200 }, (_, i) => (i < 100 ? 1 : -1)),
        Array.from({ length: 200 }, (_, i) => (i < 100 ? 0.5 : -0.5)),
      ],
      200,
    );
    const result = concatBuffers([stereoAt200], { createBuffer: factory, sampleRate: 100 });
    expect(result.durationSec).toBeCloseTo(1, 6);
    const out = result.buffer.getChannelData(0);
    expect(out).toHaveLength(100);
    expect(out[0]).toBeCloseTo(0.75, 5);
    expect(out[99]).toBeCloseTo(-0.75, 5);
  });

  it("handles empty input and ignores null-like entries without throwing", () => {
    const result = concatBuffers([], { createBuffer: factory });
    expect(result.rawDurationSec).toBe(0);
    expect(result.trimmed).toBe(false);
    expect(result.buffer.length).toBe(1);
    expect(result.durationSec).toBeCloseTo(1 / 44100, 8);

    const withEmpty = concatBuffers([fakeBuffer([Array(10).fill(0.5)], 100), fakeBuffer([], 100)], {
      createBuffer: factory,
      sampleRate: 100,
    });
    expect(withEmpty.rawDurationSec).toBeCloseTo(0.1, 6);
  });

  it("applies a custom gap and custom maximum", () => {
    const one = fakeBuffer([Array(100).fill(1)], 100);
    const result = concatBuffers([one, one], { createBuffer: factory, gapSec: 0, maxSec: 1.5, sampleRate: 100 });
    expect(result.buffer.length).toBe(150);
    expect(result.trimmed).toBe(true);
    expect(result.buffer.getChannelData(0)[100]).toBeCloseTo(1, 6);
  });
});
