import type { AudioBufferLike } from "../domain/peaks";

export const WAV_HEADER_BYTES = 44;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
}

function clampSample(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(-1, value));
}

/**
 * Encode a buffer as 16-bit PCM RIFF/WAVE (44-byte header + little-endian
 * samples). Mono is the default; a 2-channel buffer produces stereo PCM.
 * No external library is used.
 */
export function encodeWav(buffer: AudioBufferLike): Blob {
  const sampleRate = Math.max(1, Math.round(buffer.sampleRate));
  const channels = buffer.numberOfChannels >= 2 ? 2 : 1;
  const frames = Math.max(0, Math.floor(buffer.length));
  const blockAlign = channels * 2;
  const dataBytes = frames * blockAlign;
  const totalBytes = WAV_HEADER_BYTES + dataBytes;
  const bytes = new Uint8Array(totalBytes);
  const view = new DataView(bytes.buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // format = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true); // byte rate
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);

  if (channels === 1) {
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) {
      const pcm = Math.round(clampSample(data[i] ?? 0) * 32767);
      view.setInt16(WAV_HEADER_BYTES + i * 2, pcm, true);
    }
  } else {
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    for (let i = 0; i < frames; i += 1) {
      const offset = WAV_HEADER_BYTES + i * 4;
      view.setInt16(offset, Math.round(clampSample(left[i] ?? 0) * 32767), true);
      view.setInt16(offset + 2, Math.round(clampSample(right[i] ?? 0) * 32767), true);
    }
  }

  return new Blob([bytes], { type: "audio/wav" });
}
