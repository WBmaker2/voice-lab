import { describe, expect, it } from "vitest";
import { DEFAULT_EFFECT_PARAMS } from "../../src/domain/params";
import {
  compareBandEnergies,
  computeSpectrogram,
  computeSpectrogramAsync,
  describeSpectrumComparison,
} from "../../src/domain/spectrogram";
import { monoBuffer } from "./helpers";

function sineBuffer(freq: number, seconds = 0.5, sampleRate = 44100, amplitude = 0.8): AudioBuffer {
  const samples = new Float32Array(Math.floor(seconds * sampleRate));
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate) * amplitude;
  }
  return monoBuffer(samples, sampleRate);
}

describe("computeSpectrogram", () => {
  it("places a 1kHz sine in the expected frequency row", () => {
    const data = computeSpectrogram(sineBuffer(1000), { columns: 24, fftSize: 1024, maxFreq: 8000 });
    expect(data.columns).toBe(24);
    expect(data.rows).toBe(Math.floor((8000 * 1024) / 44100) + 1);
    expect(data.values).toHaveLength(24 * data.rows);
    expect(data.maxFreq).toBe(8000);
    const binHz = data.sampleRate / data.fftSize;
    for (let col = 1; col < 10; col += 1) {
      let bestRow = 0;
      let bestValue = -1;
      for (let row = 0; row < data.rows; row += 1) {
        const value = data.values[col * data.rows + row];
        if (value > bestValue) {
          bestValue = value;
          bestRow = row;
        }
      }
      const peakHz = bestRow * binHz;
      expect(Math.abs(peakHz - 1000)).toBeLessThanOrEqual(binHz);
      expect(bestValue).toBeGreaterThan(0.5);
    }
  });

  it("handles silence and empty buffers with zero values", () => {
    const silence = computeSpectrogram(monoBuffer(new Float32Array(4096)), { columns: 8 });
    expect(silence.values.every((v) => v === 0)).toBe(true);
    const empty = computeSpectrogram(monoBuffer([]), { columns: 6, fftSize: 256 });
    expect(empty.columns).toBe(6);
    expect(empty.values).toHaveLength(6 * empty.rows);
    expect(empty.values.every((v) => v === 0)).toBe(true);
  });

  it("produces the same result asynchronously and reports progress", async () => {
    const buffer = sineBuffer(440, 0.25);
    const sync = computeSpectrogram(buffer, { columns: 30 });
    const progress: number[] = [];
    const asyncData = await computeSpectrogramAsync(buffer, { columns: 30 }, { batchSize: 7, onProgress: (r) => progress.push(r) });
    expect(asyncData.columns).toBe(sync.columns);
    expect(asyncData.rows).toBe(sync.rows);
    expect(Array.from(asyncData.values)).toEqual(Array.from(sync.values));
    expect(progress[progress.length - 1]).toBe(1);
  });
});

describe("band comparison and summaries", () => {
  it("reports 0dB for identical maps and large attenuation when transformed is silent", () => {
    const original = computeSpectrogram(sineBuffer(1000), { columns: 12 });
    const same = compareBandEnergies(original, original);
    expect(same.lowDb).toBeCloseTo(0, 5);
    expect(same.midDb).toBeCloseTo(0, 5);
    expect(same.highDb).toBeCloseTo(0, 5);

    const silent = computeSpectrogram(monoBuffer(new Float32Array(4096)), { columns: 12 });
    const gone = compareBandEnergies(original, silent);
    // Values are clamped to a -70dB floor, so silence lands near -50dB in this metric.
    expect(gone.midDb).toBeLessThan(-45);
    expect(gone.midDb).toBeGreaterThan(-75);
  });

  it("describes changes using measured bands and filter parameters in both languages", () => {
    const params = { ...DEFAULT_EFFECT_PARAMS, highpassHz: 400, lowpassHz: 3200 };
    const ko = describeSpectrumComparison(params, { lowDb: -20, midDb: -2, highDb: -18 }, "ko");
    expect(ko).toContain("중간 대역");
    expect(ko).toContain("400Hz");
    expect(ko).toContain("3200Hz");
    const en = describeSpectrumComparison(params, { lowDb: -20, midDb: -2, highDb: -18 }, "en");
    expect(en).toContain("Low and high frequencies");
    expect(en).toContain("400Hz");
    expect(en).toContain("3200Hz");
    const flat = describeSpectrumComparison(DEFAULT_EFFECT_PARAMS, { lowDb: 0, midDb: 0, highDb: 0 }, "ko");
    expect(flat).toContain("비슷해요");
    const highOnly = describeSpectrumComparison(DEFAULT_EFFECT_PARAMS, { lowDb: 0, midDb: 0, highDb: -12 }, "ko");
    expect(highOnly).toContain("높은 소리");
  });
});
