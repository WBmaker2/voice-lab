import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { trimBuffer } from "../../src/audio/buffer-utils";
import { FakeAudioBuffer, monoBuffer } from "./helpers";

const originalAudioBuffer = (globalThis as { AudioBuffer?: unknown }).AudioBuffer;

beforeAll(() => {
  (globalThis as { AudioBuffer?: unknown }).AudioBuffer = FakeAudioBuffer;
});

afterAll(() => {
  (globalThis as { AudioBuffer?: unknown }).AudioBuffer = originalAudioBuffer;
});

describe("trimBuffer", () => {
  it("copies the requested range at 0.1-second resolution", () => {
    const samples = new Float32Array(1000);
    for (let i = 0; i < 1000; i += 1) samples[i] = i / 1000;
    const source = monoBuffer(samples, 1000);
    const trimmed = trimBuffer(source, 0.2, 0.5);
    expect(trimmed.sampleRate).toBe(1000);
    expect(trimmed.length).toBe(300);
    expect(trimmed.duration).toBeCloseTo(0.3, 6);
    expect(trimmed.getChannelData(0)[0]).toBeCloseTo(0.2, 5);
    expect(trimmed.getChannelData(0)[299]).toBeCloseTo(0.499, 5);
    // Original stays untouched.
    expect(source.length).toBe(1000);
    expect(source.getChannelData(0)[200]).toBeCloseTo(0.2, 5);
  });

  it("clamps ranges to the buffer and keeps at least one sample", () => {
    const source = monoBuffer([0.1, 0.2, 0.3, 0.4], 100);
    expect(trimBuffer(source, -1, 10).length).toBe(4);
    const collapsed = trimBuffer(source, 0.03, 0.03);
    expect(collapsed.length).toBe(1);
    const outside = trimBuffer(source, 5, 9);
    expect(outside.length).toBe(1);
    expect(outside.duration).toBeGreaterThan(0);
  });

  it("preserves two channels when trimming a stereo buffer", () => {
    const stereo = new FakeAudioBuffer({
      length: 400,
      numberOfChannels: 2,
      sampleRate: 1000,
      channels: [new Float32Array(400).fill(0.25), new Float32Array(400).fill(-0.5)],
    });
    const trimmed = trimBuffer(stereo as unknown as AudioBuffer, 0.1, 0.3);
    expect(trimmed.numberOfChannels).toBe(2);
    expect(trimmed.length).toBe(200);
    expect(trimmed.getChannelData(0)[0]).toBeCloseTo(0.25, 6);
    expect(trimmed.getChannelData(1)[0]).toBeCloseTo(-0.5, 6);
  });
});
