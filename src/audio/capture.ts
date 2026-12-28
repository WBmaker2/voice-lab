export type CapturePhase = "idle" | "requesting" | "recording" | "stopping" | "done" | "error" | "cancelled";

export type CaptureErrorCode =
  | "unsupported"
  | "permission"
  | "not-found"
  | "busy"
  | "unknown"
  | "empty"
  | "failed"
  | "cancelled";

export class CaptureError extends Error {
  readonly code: CaptureErrorCode;
  constructor(code: CaptureErrorCode, message: string) {
    super(message);
    this.name = "CaptureError";
    this.code = code;
  }
}

export type LevelInfo = {
  rms: number;
  db: number;
  normalized: number;
  bars: number;
  label: string;
  category: "silent" | "quiet" | "normal" | "loud" | "very-loud";
};

export type CaptureResult = {
  /** Present when the MediaRecorder fallback path was used. */
  blob: Blob | null;
  mimeType: string;
  durationSec: number;
  autoStopped: boolean;
  /** Present when the AudioWorklet PCM path was used. */
  pcm?: { samples: Float32Array; sampleRate: number };
};

export type CaptureCallbacks = {
  onTick?: (elapsedSec: number, maxSec: number) => void;
  onLevel?: (level: LevelInfo) => void;
  onComplete?: (result: CaptureResult) => void;
  onError?: (error: CaptureError) => void;
};

export const LEVEL_BAR_COUNT = 12;
export const ALLOWED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/webm",
] as const;

export function levelFromRms(rms: number): LevelInfo {
  const safeRms = Number.isFinite(rms) && rms > 0 ? rms : 0;
  const rawDb = 20 * Math.log10(Math.max(safeRms, 1e-6));
  const db = Math.max(-60, Math.min(0, rawDb));
  const normalized = Math.max(0, Math.min(1, (db + 60) / 60));
  const bars = Math.max(1, Math.min(LEVEL_BAR_COUNT, Math.round(normalized * LEVEL_BAR_COUNT)));

  let label: string;
  let category: LevelInfo["category"];
  if (db < -40) {
    label = "매우 작음";
    category = "silent";
  } else if (db < -25) {
    label = "작음";
    category = "quiet";
  } else if (db < -12) {
    label = "보통";
    category = "normal";
  } else if (db < -4) {
    label = "큼";
    category = "loud";
  } else {
    label = "매우 큼";
    category = "very-loud";
  }
  return { rms: safeRms, db, normalized, bars, label, category };
}

export function computeRmsFromBytes(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const value = (bytes[i] - 128) / 128;
    sum += value * value;
  }
  return Math.sqrt(sum / bytes.length);
}

export function isRecordingSupported(): boolean {
  return Boolean(
    typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function" &&
      typeof MediaRecorder !== "undefined" &&
      typeof AudioContext !== "undefined",
  );
}

export function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const candidate of ALLOWED_MIME_TYPES) {
    try {
      if (typeof MediaRecorder.isTypeSupported !== "function" || MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Keep trying the next candidate.
    }
  }
  return "";
}

function errorName(error: unknown): string {
  if (error && typeof error === "object" && "name" in error) return String((error as { name: unknown }).name);
  return "";
}

/** Turn raw getUserMedia / MediaRecorder errors into actionable Korean copy. */
export function mapCaptureError(error: unknown): CaptureError {
  if (error instanceof CaptureError) return error;
  const name = errorName(error);
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return new CaptureError(
      "permission",
      "마이크 권한이 거부됐어요. 브라우저 주소창의 마이크 권한을 ‘허용’으로 바꾸거나, 아래에서 오디오 파일을 불러와 보세요.",
    );
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return new CaptureError(
      "not-found",
      "마이크를 찾을 수 없어요. 마이크가 연결되어 있는지 확인하거나, 아래에서 오디오 파일을 불러와 보세요.",
    );
  }
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
    return new CaptureError(
      "busy",
      "마이크를 지금 쓸 수 없어요. 다른 앱이 마이크를 쓰고 있다면 닫고 다시 시도해 주세요. 오디오 파일을 불러와도 좋아요.",
    );
  }
  return new CaptureError(
    "unknown",
    "마이크를 시작하지 못했어요. 잠시 후 다시 시도하거나, 아래에서 오디오 파일을 불러와 보세요.",
  );
}

export const UNSUPPORTED_CAPTURE_MESSAGE =
  "이 브라우저는 녹음을 지원하지 않아요. 아래에서 오디오 파일을 불러와 실험해 보세요.";

function stopStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Already stopped.
    }
  }
}

export async function queryMicrophonePermission(): Promise<PermissionState | "unknown"> {
  try {
    const permissions = (navigator as Navigator & { permissions?: Permissions }).permissions;
    if (!permissions || typeof permissions.query !== "function") return "unknown";
    const status = await permissions.query({ name: "microphone" as PermissionName });
    return status.state;
  } catch {
    return "unknown";
  }
}

/**
 * One microphone recording session.
 *
 * - The first (and only) permission request happens inside `start()`.
 * - Tracks are stopped the moment recording ends or is cancelled.
 * - Reaching `maxSec` stops automatically and reports through callbacks.
 */
export class RecorderSession {
  private phaseValue: CapturePhase = "idle";
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private stoppedAtSec = 0;
  private maxSec = 10;
  private callbacks: CaptureCallbacks = {};
  private tickTimer: number | null = null;
  private safetyTimer: number | null = null;
  private stopPromise: Promise<CaptureResult> | null = null;
  private resolveStop: ((result: CaptureResult) => void) | null = null;
  private rejectStop: ((error: Error) => void) | null = null;
  private finishReason: "manual" | "auto" = "manual";
  private chosenMime = "";
  private levelBuffer: Uint8Array<ArrayBuffer> | null = null;
  private finalized = false;
  // AudioWorklet PCM path (preferred). Falls back to MediaRecorder below.
  private pcmMode = false;
  private pcmChunks: Float32Array[] = [];
  private pcmSampleRate = 44100;
  private pcmNode: AudioWorkletNode | null = null;

  get phase(): CapturePhase {
    return this.phaseValue;
  }

  get isRecording(): boolean {
    return this.phaseValue === "recording";
  }

  get isActive(): boolean {
    return this.phaseValue === "requesting" || this.phaseValue === "recording" || this.phaseValue === "stopping";
  }

  get elapsedSec(): number {
    if (!this.startedAt) return 0;
    return Math.min(this.maxSec, Math.max(0, (Date.now() - this.startedAt) / 1000));
  }

  /** Request the microphone and begin recording. Never call this on page load. */
  async start(maxSec: number, callbacks: CaptureCallbacks = {}): Promise<void> {
    if (this.phaseValue !== "idle") {
      throw new CaptureError("failed", "이미 사용한 녹음 세션이에요. 새로 시작해 주세요.");
    }
    this.maxSec = Math.min(10, Math.max(1, Number.isFinite(maxSec) ? maxSec : 10));
    this.callbacks = callbacks;

    if (!isRecordingSupported()) {
      this.phaseValue = "error";
      throw new CaptureError("unsupported", UNSUPPORTED_CAPTURE_MESSAGE);
    }

    this.phaseValue = "requesting";
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      // cancel() may have run while getUserMedia was pending.
      if ((this.phaseValue as CapturePhase) === "cancelled") {
        throw new CaptureError("cancelled", "녹음을 취소했어요.");
      }
      this.phaseValue = "error";
      throw mapCaptureError(error);
    }

    if ((this.phaseValue as CapturePhase) === "cancelled") {
      stopStream(stream);
      throw new CaptureError("cancelled", "녹음을 취소했어요.");
    }
    this.stream = stream;

    try {
      this.audioCtx = new AudioContext();
      void this.audioCtx.resume().catch(() => undefined);
      const source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.5;
      source.connect(this.analyser);
      this.levelBuffer = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));

      // Preferred path: collect raw PCM on the audio thread. This avoids codec
      // round-trips and decodeAudioData entirely. Any failure falls through to
      // the MediaRecorder path below.
      const pcmReady = await this.trySetupPcmRecorder(source);
      if ((this.phaseValue as CapturePhase) === "cancelled") {
        throw new CaptureError("cancelled", "녹음을 취소했어요.");
      }

      if (!pcmReady) {
        this.chosenMime = pickMimeType();
        try {
          this.recorder = this.chosenMime
            ? new MediaRecorder(stream, { mimeType: this.chosenMime })
            : new MediaRecorder(stream);
        } catch {
          this.chosenMime = "";
          this.recorder = new MediaRecorder(stream);
        }
        this.chunks = [];
        this.recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) this.chunks.push(event.data);
        };
        this.recorder.onstop = () => this.finalize();
        this.recorder.onerror = () => {
          if (this.phaseValue === "recording") {
            void this.finish("manual").catch(() => undefined);
          } else if (this.phaseValue === "stopping") {
            this.finalize();
          }
        };
      }

      this.startedAt = Date.now();
      if (this.recorder) this.recorder.start(250);
      this.phaseValue = "recording";
      this.callbacks.onTick?.(0, this.maxSec);
      this.callbacks.onLevel?.(levelFromRms(0));
      this.tickTimer = window.setInterval(() => this.tick(), 50);
    } catch (error) {
      this.stopStreamTracks();
      this.closeAudio();
      if ((this.phaseValue as CapturePhase) === "cancelled" || (error instanceof CaptureError && error.code === "cancelled")) {
        this.phaseValue = "cancelled";
        throw new CaptureError("cancelled", "녹음을 취소했어요.");
      }
      this.phaseValue = "error";
      if (error instanceof CaptureError) throw error;
      throw new CaptureError(
        "failed",
        "녹음을 시작하지 못했어요. 잠시 후 다시 시도하거나, 아래에서 오디오 파일을 불러와 보세요.",
      );
    }
  }

  private async trySetupPcmRecorder(source: MediaStreamAudioSourceNode): Promise<boolean> {
    const ctx = this.audioCtx;
    if (!ctx || !ctx.audioWorklet || typeof AudioWorkletNode === "undefined") return false;
    try {
      const workletUrl = new URL("pcm-recorder-worklet.js", document.baseURI).href;
      await ctx.audioWorklet.addModule(workletUrl);
      if (!this.audioCtx || this.phaseValue === "cancelled") return false;
      const node = new AudioWorkletNode(ctx, "pcm-recorder", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: "explicit",
        channelInterpretation: "speakers",
      });
      const silent = ctx.createGain();
      silent.gain.value = 0;
      this.pcmChunks = [];
      this.pcmSampleRate = ctx.sampleRate;
      node.port.onmessage = (event: MessageEvent) => {
        const data = event.data as { type?: string; samples?: Float32Array } | null;
        if (!data) return;
        if (data.type === "chunk" && data.samples instanceof Float32Array) {
          this.pcmChunks.push(data.samples);
        } else if (data.type === "flushed") {
          this.finalize();
        }
      };
      node.onprocessorerror = () => {
        if (this.phaseValue === "recording") {
          void this.finish("manual").catch(() => undefined);
        } else if (this.phaseValue === "stopping") {
          this.finalize();
        }
      };
      source.connect(node);
      node.connect(silent);
      silent.connect(ctx.destination);
      this.pcmNode = node;
      this.pcmMode = true;
      return true;
    } catch {
      this.pcmMode = false;
      this.pcmNode = null;
      this.pcmChunks = [];
      return false;
    }
  }

  /** Stop manually and resolve with the recorded blob. Mic tracks are released first. */
  stop(): Promise<CaptureResult> {
    if (this.phaseValue === "stopping" && this.stopPromise) return this.stopPromise;
    if (this.phaseValue === "recording") return this.finish("manual");
    return Promise.reject(
      new CaptureError(this.phaseValue === "cancelled" ? "cancelled" : "failed", "지금은 녹음을 멈출 수 없어요."),
    );
  }

  /** Abandon the take, release the microphone immediately, and discard chunks. */
  cancel(): void {
    if (this.phaseValue === "idle") {
      this.phaseValue = "cancelled";
      return;
    }
    if (this.phaseValue === "cancelled" || this.phaseValue === "done" || this.phaseValue === "error") return;

    this.phaseValue = "cancelled";
    this.clearTimers();
    this.stopStreamTracks();
    if (this.pcmNode) {
      this.pcmNode.port.onmessage = null;
      this.pcmNode.onprocessorerror = null;
    }
    this.closeAudio();
    this.pcmChunks = [];
    this.pcmMode = false;

    const recorder = this.recorder;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // Ignore; the stream is already stopped.
        }
      }
    }
    this.chunks = [];
    const reject = this.rejectStop;
    this.resolveStop = null;
    this.rejectStop = null;
    if (reject) reject(new CaptureError("cancelled", "녹음을 취소했어요."));
  }

  private tick(): void {
    if (this.phaseValue !== "recording") return;
    const elapsed = this.elapsedSec;
    this.callbacks.onTick?.(elapsed, this.maxSec);

    if (this.analyser && this.levelBuffer) {
      try {
        this.analyser.getByteTimeDomainData(this.levelBuffer);
        const rms = computeRmsFromBytes(this.levelBuffer);
        this.callbacks.onLevel?.(levelFromRms(rms));
      } catch {
        // Meter errors must never break recording.
      }
    }

    if (elapsed >= this.maxSec) {
      void this.finish("auto").catch(() => undefined);
    }
  }

  private finish(reason: "manual" | "auto"): Promise<CaptureResult> {
    if (this.stopPromise) return this.stopPromise;
    if (this.phaseValue !== "recording") {
      return Promise.reject(
        new CaptureError(this.phaseValue === "cancelled" ? "cancelled" : "failed", "지금은 녹음을 멈출 수 없어요."),
      );
    }
    this.phaseValue = "stopping";
    this.finishReason = reason;
    this.stoppedAtSec = Math.min(this.maxSec, Math.max(0.05, (Date.now() - this.startedAt) / 1000));
    this.clearTimers();

    this.stopPromise = new Promise<CaptureResult>((resolve, reject) => {
      this.resolveStop = resolve;
      this.rejectStop = reject;
    });

    if (reason === "auto") {
      this.stopPromise.then(
        (result) => this.callbacks.onComplete?.(result),
        (error: unknown) => {
          if (error instanceof CaptureError && error.code === "cancelled") return;
          this.callbacks.onError?.(mapCaptureError(error));
        },
      );
    }

    if (this.pcmMode) {
      // Flush the worklet's remaining samples, then release the microphone.
      try {
        this.pcmNode?.port.postMessage({ type: "flush" });
      } catch {
        queueMicrotask(() => this.finalize());
      }
      this.stopStreamTracks();
      this.safetyTimer = window.setTimeout(() => this.finalize(), 900);
      return this.stopPromise;
    }

    const recorder = this.recorder;
    // Ask MediaRecorder to flush its final chunk, then release the microphone
    // in the same tick. Remaining chunks are already held in memory.
    if (!recorder || recorder.state === "inactive") {
      this.stopStreamTracks();
      queueMicrotask(() => this.finalize());
    } else {
      try {
        recorder.stop();
      } catch {
        queueMicrotask(() => this.finalize());
      }
      this.stopStreamTracks();
    }
    // Safety net for browsers that fail to emit `stop`.
    this.safetyTimer = window.setTimeout(() => this.finalize(), 1800);
    return this.stopPromise;
  }

  private finalize(): void {
    if (this.finalized) return;
    if (this.phaseValue !== "stopping") return;
    this.finalized = true;
    this.clearTimers();
    this.stopStreamTracks();
    this.closeAudio();

    if (this.pcmMode) {
      const sampleRate = this.pcmSampleRate;
      const total = this.pcmChunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const frames = Math.min(total, Math.round(this.maxSec * sampleRate));
      if (frames <= 0) {
        this.phaseValue = "error";
        const reject = this.rejectStop;
        this.resolveStop = null;
        this.rejectStop = null;
        reject?.(new CaptureError("empty", "녹음을 읽지 못했어요. 다시 시도해 주세요."));
        return;
      }
      const samples = new Float32Array(frames);
      let offset = 0;
      for (const chunk of this.pcmChunks) {
        if (offset >= frames) break;
        const take = Math.min(chunk.length, frames - offset);
        samples.set(chunk.subarray(0, take), offset);
        offset += take;
      }
      this.pcmChunks = [];
      const durationSec = Math.max(0.05, frames / sampleRate);
      this.phaseValue = "done";
      const result: CaptureResult = {
        blob: null,
        mimeType: "audio/pcm",
        durationSec,
        autoStopped: this.finishReason === "auto",
        pcm: { samples, sampleRate },
      };
      const resolve = this.resolveStop;
      this.resolveStop = null;
      this.rejectStop = null;
      resolve?.(result);
      return;
    }

    const mimeType = this.recorder?.mimeType || this.chosenMime || "audio/webm";
    const blob = new Blob(this.chunks, { type: mimeType });
    if (blob.size === 0) {
      this.phaseValue = "error";
      const reject = this.rejectStop;
      this.resolveStop = null;
      this.rejectStop = null;
      reject?.(new CaptureError("empty", "녹음을 읽지 못했어요. 다시 시도해 주세요."));
      return;
    }

    this.phaseValue = "done";
    const result: CaptureResult = {
      blob,
      mimeType,
      durationSec: this.stoppedAtSec,
      autoStopped: this.finishReason === "auto",
    };
    const resolve = this.resolveStop;
    this.resolveStop = null;
    this.rejectStop = null;
    resolve?.(result);
  }

  private clearTimers(): void {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.safetyTimer !== null) {
      window.clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
  }

  private stopStreamTracks(): void {
    stopStream(this.stream);
    this.stream = null;
  }

  private closeAudio(): void {
    const ctx = this.audioCtx;
    this.audioCtx = null;
    this.analyser = null;
    this.levelBuffer = null;
    this.pcmNode = null;
    if (ctx) {
      try {
        void ctx.close().catch(() => undefined);
      } catch {
        // Already closed.
      }
    }
  }
}
