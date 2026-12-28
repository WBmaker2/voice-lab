import { describe, expect, it } from "vitest";
import { WAV_HEADER_BYTES, encodeWav } from "../../src/audio/wav";
import { ascii, fakeBuffer, monoBuffer, parseWav } from "./helpers";

describe("encodeWav", () => {
  it("writes a valid 44-byte RIFF/WAVE header and 16-bit mono data", async () => {
    const blob = encodeWav(monoBuffer([0, 0.5, -0.5, 1, -1, 2, -2, 0.25]));
    expect(blob.type).toBe("audio/wav");
    const { bytes, view, samples } = await parseWav(blob);
    expect(bytes).toHaveLength(WAV_HEADER_BYTES + 8 * 2);
    expect(bytes).toHaveLength(60);

    expect(ascii(view, 0, 4)).toBe("RIFF");
    expect(view.getUint32(4, true)).toBe(36 + 16);
    expect(ascii(view, 8, 4)).toBe("WAVE");
    expect(ascii(view, 12, 4)).toBe("fmt ");
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(28, true)).toBe(44100 * 2);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(ascii(view, 36, 4)).toBe("data");
    expect(view.getUint32(40, true)).toBe(16);
    expect(view.getUint32(4, true)).toBe(bytes.length - 8);

    expect(samples).toEqual([0, 16384, -16383, 32767, -32767, 32767, -32767, 8192]);
    for (const sample of samples) {
      expect(sample).toBeGreaterThanOrEqual(-32768);
      expect(sample).toBeLessThanOrEqual(32767);
    }
  });

  it("matches total size = 44 + samples * 2 for 10 seconds", async () => {
    const frames = 44100 * 10;
    const data = new Float32Array(frames);
    for (let i = 0; i < frames; i += 1) data[i] = Math.sin((i / 44100) * Math.PI * 2 * 220) * 0.8;
    const blob = encodeWav(monoBuffer(data));
    expect(blob.size).toBe(44 + frames * 2);
    expect(blob.size).toBe(882044);
    const view = new DataView(await blob.arrayBuffer());
    expect(view.getUint32(40, true)).toBe(frames * 2);
    expect(view.getUint32(4, true)).toBe(36 + frames * 2);
  });

  it("clamps out-of-range samples and handles zero-length buffers", async () => {
    const quiet = await parseWav(encodeWav(monoBuffer([-3, 3, Number.NaN])));
    expect(quiet.samples).toEqual([-32767, 32767, 0]);

    const empty = encodeWav(monoBuffer([]));
    expect(empty.size).toBe(44);
    const { view } = await parseWav(empty);
    expect(view.getUint32(40, true)).toBe(0);
    expect(view.getUint32(4, true)).toBe(36);
  });

  it("encodes a two-channel buffer as interleaved stereo PCM", async () => {
    const stereo = fakeBuffer([
      [1, 0, 0.5],
      [-1, 0, 0.5],
    ]);
    const blob = encodeWav(stereo);
    const { bytes, view, samples } = await parseWav(blob);
    expect(bytes.length).toBe(44 + 3 * 4);
    expect(view.getUint16(22, true)).toBe(2); // channels
    expect(view.getUint32(28, true)).toBe(44100 * 4); // byte rate
    expect(view.getUint16(32, true)).toBe(4); // block align
    expect(view.getUint32(40, true)).toBe(12); // data bytes
    expect(samples).toEqual([32767, -32767, 0, 0, 16384, 16384]);
  });

  it("uses the buffer's sample rate in the header", async () => {
    const { view } = await parseWav(encodeWav(monoBuffer([0.1, 0.2], 48000)));
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint32(28, true)).toBe(96000);
  });
});
