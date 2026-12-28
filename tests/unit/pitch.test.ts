import { describe, expect, it } from "vitest";
import { estimatePitchTrack } from "../../src/domain/pitch";
import { pitchShiftChannels } from "../../src/domain/pitch-shift";

function sine(freq: number, seconds: number, sampleRate = 44100, amplitude = 0.6): Float32Array {
  const out = new Float32Array(Math.floor(seconds * sampleRate));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate) * amplitude;
  }
  return out;
}

describe("estimatePitchTrack", () => {
  it("estimates 220Hz and 440Hz sine waves within a few hertz", () => {
    const low = estimatePitchTrack(sine(220, 0.8), 44100, { frames: 16 });
    expect(low.medianHz).toBeGreaterThan(210);
    expect(low.medianHz).toBeLessThan(231);
    expect(low.voicedRatio).toBeGreaterThan(0.8);
    const high = estimatePitchTrack(sine(440, 0.8), 44100, { frames: 16 });
    expect(high.medianHz).toBeGreaterThan(425);
    expect(high.medianHz).toBeLessThan(455);
  });

  it("returns no pitch for silence and too-short input", () => {
    expect(estimatePitchTrack(new Float32Array(44100), 44100).medianHz).toBe(0);
    expect(estimatePitchTrack(new Float32Array(10), 44100).voicedRatio).toBe(0);
    expect(estimatePitchTrack(new Float32Array(0), 44100).medianHz).toBe(0);
  });

  it("follows a pitch that changes in the middle", () => {
    const a = sine(200, 0.6);
    const b = sine(300, 0.6);
    const combined = new Float32Array(a.length + b.length);
    combined.set(a, 0);
    combined.set(b, a.length);
    const track = estimatePitchTrack(combined, 44100, { frames: 24 });
    const firstHalf = Array.from(track.hz.slice(1, 9)).filter((v) => v > 0);
    const secondHalf = Array.from(track.hz.slice(15, 23)).filter((v) => v > 0);
    const avg = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);
    expect(avg(firstHalf)).toBeGreaterThan(190);
    expect(avg(firstHalf)).toBeLessThan(212);
    expect(avg(secondHalf)).toBeGreaterThan(285);
    expect(avg(secondHalf)).toBeLessThan(316);
  });
});

describe("pitchShiftChannels", () => {
  it("shifts pitch up and down while keeping the exact frame count", () => {
    const input = sine(220, 1.2);
    const up = pitchShiftChannels([input], 44100, 5)[0];
    expect(up.length).toBe(input.length);
    const upHz = estimatePitchTrack(up, 44100, { frames: 24 }).medianHz;
    expect(upHz).toBeGreaterThan(275);
    expect(upHz).toBeLessThan(312);

    const down = pitchShiftChannels([input], 44100, -5)[0];
    expect(down.length).toBe(input.length);
    const downHz = estimatePitchTrack(down, 44100, { frames: 24 }).medianHz;
    expect(downHz).toBeGreaterThan(155);
    expect(downHz).toBeLessThan(176);
  });

  it("leaves zero shift and very short buffers effectively unchanged", () => {
    const input = sine(330, 0.2);
    const same = pitchShiftChannels([input], 44100, 0)[0];
    expect(Array.from(same)).toEqual(Array.from(input));
    expect(same).not.toBe(input);
    const tiny = new Float32Array([0.1, -0.1, 0.05, 0]);
    expect(Array.from(pitchShiftChannels([tiny], 44100, 4)[0])).toEqual(Array.from(tiny));
  });

  it("processes each channel independently and stays within range", () => {
    const left = sine(180, 0.6);
    const right = sine(260, 0.6);
    const [l, r] = pitchShiftChannels([left, right], 44100, 3);
    expect(l.length).toBe(left.length);
    expect(r.length).toBe(right.length);
    const lHz = estimatePitchTrack(l, 44100, { frames: 16 }).medianHz;
    const rHz = estimatePitchTrack(r, 44100, { frames: 16 }).medianHz;
    expect(lHz).toBeGreaterThan(200);
    expect(lHz).toBeLessThan(230);
    expect(rHz).toBeGreaterThan(290);
    expect(rHz).toBeLessThan(328);
    expect(Math.max(...Array.from(l).map(Math.abs))).toBeLessThan(1.2);
  });
});
