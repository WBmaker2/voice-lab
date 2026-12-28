import { normalizePeak, peakOf } from "../domain/peaks";
import type { PreparedClip } from "../domain/types";
import { TARGET_SAMPLE_RATE, resampleToMono, silenceRatio } from "./buffer-utils";

export { normalizePeak };

export const MIN_CLIP_SEC = 0.2;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const SILENCE_RATIO_WARN = 0.95;
export const SILENCE_WARNING = "거의 들리지 않아요. 마이크 가까이에서 말해 보세요.";
export const DECODE_ERROR_MESSAGE =
  "이 파일 형식은 브라우저에서 읽을 수 없어요. MP3·WAV로 다시 시도해 주세요.";
export const TOO_SHORT_MESSAGE = "녹음이 너무 짧아요. 1초 이상 말해 주세요.";

export class AudioDecodeError extends Error {
  readonly code = "decode";
  constructor(message = DECODE_ERROR_MESSAGE) {
    super(message);
    this.name = "AudioDecodeError";
  }
}

export class ClipTooShortError extends Error {
  readonly code = "too-short";
  constructor(message = TOO_SHORT_MESSAGE) {
    super(message);
    this.name = "ClipTooShortError";
  }
}

export class FileTooLargeError extends Error {
  readonly code = "too-large";
  constructor(message = "파일이 너무 커요. 20MB 이하의 오디오 파일을 골라 주세요.") {
    super(message);
    this.name = "FileTooLargeError";
  }
}

export class EmptyFileError extends Error {
  readonly code = "empty";
  constructor(message = "파일이 비어 있어요. 다른 오디오 파일을 골라 주세요.") {
    super(message);
    this.name = "EmptyFileError";
  }
}

async function decodeWithContext(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  if (!data || data.byteLength === 0) throw new AudioDecodeError();
  try {
    // decodeAudioData detaches the buffer, so always hand it a copy.
    return await ctx.decodeAudioData(data.slice(0));
  } catch {
    throw new AudioDecodeError();
  }
}

/**
 * Decode arbitrary recorder/file bytes, convert to mono 44.1kHz, trim to
 * `maxSec`, warn about near-silence, and normalise the peak to -1dBFS.
 */
export async function prepareClip(
  ctx: BaseAudioContext,
  data: ArrayBuffer,
  maxSec: number,
): Promise<PreparedClip> {
  const decoded = await decodeWithContext(ctx, data);
  const originalDurationSec = decoded.duration;
  const safeMaxSec = Math.max(MIN_CLIP_SEC, Number.isFinite(maxSec) ? maxSec : 10);
  const targetFrames = Math.round(safeMaxSec * TARGET_SAMPLE_RATE);

  if (decoded.length === 0 || originalDurationSec < MIN_CLIP_SEC) {
    throw new ClipTooShortError();
  }

  const buffer = resampleToMono(decoded, TARGET_SAMPLE_RATE, targetFrames);
  if (buffer.duration < MIN_CLIP_SEC - 1e-4) throw new ClipTooShortError();

  const warnings: string[] = [];
  const ratio = silenceRatio(buffer, 0.01);
  if (ratio >= SILENCE_RATIO_WARN) warnings.push(SILENCE_WARNING);

  if (peakOf(buffer) > 0) normalizePeak(buffer, -1);

  const trimmed = originalDurationSec > safeMaxSec + 0.02;
  if (trimmed) {
    warnings.unshift(`최대 ${safeMaxSec}초까지만 사용했어요. 나머지는 잘라냈어요.`);
  }

  return {
    buffer,
    warnings,
    trimmed,
    originalDurationSec,
    silenceRatio: ratio,
  };
}

/** Design-document signature: returns just the prepared mono buffer. */
export async function decodeToMono(ctx: BaseAudioContext, data: ArrayBuffer, maxSec: number): Promise<AudioBuffer> {
  return (await prepareClip(ctx, data, maxSec)).buffer;
}

/** Validate size, read local bytes, then prepare the clip. Nothing is uploaded. */
export async function prepareFileClip(ctx: BaseAudioContext, file: File, maxSec: number): Promise<PreparedClip> {
  if (file.size <= 0) throw new EmptyFileError();
  if (file.size > MAX_FILE_BYTES) throw new FileTooLargeError();
  let data: ArrayBuffer;
  try {
    data = await file.arrayBuffer();
  } catch {
    throw new AudioDecodeError("파일을 읽지 못했어요. 파일이 손상되지 않았는지 확인해 주세요.");
  }
  return prepareClip(ctx, data, maxSec);
}

/** Convert recorder output (WebM/Opus, MP4, Ogg…) into a prepared clip. */
export async function prepareRecordedClip(
  ctx: BaseAudioContext,
  blob: Blob,
  maxSec: number,
): Promise<PreparedClip> {
  if (!blob || blob.size === 0) {
    throw new AudioDecodeError("녹음을 읽지 못했어요. 다시 시도해 주세요.");
  }
  let data: ArrayBuffer;
  try {
    data = await blob.arrayBuffer();
  } catch {
    throw new AudioDecodeError("녹음을 읽지 못했어요. 다시 시도해 주세요.");
  }
  return prepareClip(ctx, data, maxSec);
}
