import type { AudioBufferLike } from "../domain/peaks";

export const WAV_HEADER_BYTES = 44;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
}

function clampSample(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(-1, value));
}

function monoAt(buffer: AudioBufferLike, index: number): number {
  const channels = Math.max(1, buffer.numberOfChannels);
  if (channels === 1) return buffer.getChannelData(0)[index] ?? 0;
  let sum = 0;
  for (let c = 0; c < channels; c += 1) sum += buffer.getChannelData(c)[index] ?? 0;
  return sum / channels;
}

/**
 * Encode a mono audio buffer as 16-bit PCM RIFF/WAVE (44-byte header +
 * interleaved little-endian samples). No external library is used.
 */
export function encodeWav(buffer: AudioBufferLike): Blob {
  const sampleRate = Math.max(1, Math.round(buffer.sampleRate));
  const frames = Math.max(0, Math.floor(buffer.length));
  const dataBytes = frames * 2;
  const totalBytes = WAV_HEADER_BYTES + dataBytes;
  const bytes = new Uint8Array(totalBytes);
  const view = new DataView(bytes.buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // format = PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < frames; i += 1) {
    const value = clampSample(monoAt(buffer, i));
    const pcm = Math.round(value * 32767);
    view.setInt16(WAV_HEADER_BYTES + i * 2, pcm, true);
  }

  return new Blob([bytes], { type: "audio/wav" });
}
