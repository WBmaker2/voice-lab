export const PLAYBACK_GAIN = 0.8;
export const SEQUENCE_GAP_SEC = 1.5;

export type PlayKind = "original" | "result" | "sequence" | "duo" | "pin" | "story";

export type PlaybackPhase = "idle" | "original" | "gap" | "result" | "duo" | "pin" | "story";

export type PlaybackState = {
  kind: PlayKind | null;
  phase: PlaybackPhase;
  playing: boolean;
  /** Position inside the active segment (or inside the 1.5s gap). */
  positionSec: number;
  /** Duration of the active segment (or the gap). */
  durationSec: number;
  /** Elapsed time on the whole playback timeline. */
  timelineSec: number;
  timelineDurationSec: number;
  label: string;
};

export const IDLE_PLAYBACK_STATE: PlaybackState = Object.freeze({
  kind: null,
  phase: "idle",
  playing: false,
  positionSec: 0,
  durationSec: 0,
  timelineSec: 0,
  timelineDurationSec: 0,
  label: "재생 안 함",
});

type SegmentSpec = {
  buffer: AudioBuffer;
  phase: Exclude<PlaybackPhase, "idle">;
  label: string;
  startOffsetSec: number;
  segmentDurationSec: number;
  isGap?: boolean;
};

type ActiveSegment = SegmentSpec & {
  endOffsetSec: number;
};

type Session = {
  kind: PlayKind;
  ctxStartTime: number;
  totalDurationSec: number;
  segments: ActiveSegment[];
  sources: AudioBufferSourceNode[];
  timer: number;
  timelineDurationSec: number;
};

export type PlaybackListener = (state: PlaybackState) => void;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Single reusable AudioContext player for original/result A-B listening.
 * Starting a new playback immediately stops whatever was playing before.
 */
export class Player {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private volume = 0.7;
  private playbackEnabled = true;
  private session: Session | null = null;
  private listeners = new Set<PlaybackListener>();
  private state: PlaybackState = { ...IDLE_PLAYBACK_STATE };
  private readonly onVisibilityChange = (): void => {
    if (typeof document !== "undefined" && document.hidden) this.stop();
  };

  constructor() {
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.onVisibilityChange);
    }
  }

  subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state });
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): PlaybackState {
    return { ...this.state };
  }

  setVolume(volume: number): void {
    this.volume = clamp01(Number.isFinite(volume) ? volume : 0.7);
    if (this.ctx && this.master) {
      const target = this.volume * PLAYBACK_GAIN;
      try {
        this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
      } catch {
        this.master.gain.value = target;
      }
    }
  }

  /** Visual-only mode ("quiet lab") disables and stops all playback. */
  setPlaybackEnabled(enabled: boolean): void {
    this.playbackEnabled = enabled;
    if (!enabled) this.stop();
  }

  get isPlaybackEnabled(): boolean {
    return this.playbackEnabled;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error("Web Audio를 지원하지 않아요.");
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume * PLAYBACK_GAIN;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private emit(state: PlaybackState): void {
    this.state = state;
    for (const listener of this.listeners) listener({ ...state });
  }

  playOriginal(buffer: AudioBuffer): void {
    if (!this.playbackEnabled) return;
    this.start("original", [
      { buffer, phase: "original", label: "원본", startOffsetSec: 0, segmentDurationSec: buffer.duration },
    ]);
  }

  playResult(buffer: AudioBuffer): void {
    if (!this.playbackEnabled) return;
    this.start("result", [
      { buffer, phase: "result", label: "변신", startOffsetSec: 0, segmentDurationSec: buffer.duration },
    ]);
  }

  playDuo(buffer: AudioBuffer): void {
    if (!this.playbackEnabled) return;
    this.start("duo", [
      { buffer, phase: "duo", label: "대화 장면", startOffsetSec: 0, segmentDurationSec: buffer.duration },
    ]);
  }

  playStory(buffer: AudioBuffer): void {
    if (!this.playbackEnabled) return;
    this.start("story", [
      { buffer, phase: "story", label: "스토리 보드", startOffsetSec: 0, segmentDurationSec: buffer.duration },
    ]);
  }

  playPin(buffer: AudioBuffer, label: string): void {
    if (!this.playbackEnabled) return;
    this.start("pin", [
      { buffer, phase: "pin", label: label || "비교 핀", startOffsetSec: 0, segmentDurationSec: buffer.duration },
    ]);
  }

  playSequence(original: AudioBuffer, result: AudioBuffer, gapSec = SEQUENCE_GAP_SEC): void {
    if (!this.playbackEnabled) return;
    this.start("sequence", [
      { buffer: original, phase: "original", label: "원본", startOffsetSec: 0, segmentDurationSec: original.duration },
      {
        buffer: result,
        phase: "gap",
        label: "잠시 후 변신",
        startOffsetSec: original.duration,
        segmentDurationSec: gapSec,
        isGap: true,
      },
      {
        buffer: result,
        phase: "result",
        label: "변신",
        startOffsetSec: original.duration + gapSec,
        segmentDurationSec: result.duration,
      },
    ]);
  }

  private start(kind: PlayKind, specs: SegmentSpec[]): void {
    if (!this.playbackEnabled) return;
    if (specs.length === 0) return;
    this.stopInternal();

    let ctx: AudioContext;
    try {
      ctx = this.ensureContext();
    } catch {
      this.emit({ ...IDLE_PLAYBACK_STATE });
      return;
    }
    if (!this.master) return;

    const startTime = ctx.currentTime + 0.025;
    const sources: AudioBufferSourceNode[] = [];
    const segments: ActiveSegment[] = [];

    for (const spec of specs) {
      const segmentDuration = spec.segmentDurationSec;
      const segStart = startTime + spec.startOffsetSec;
      const segEnd = segStart + segmentDuration;
      segments.push({ ...spec, endOffsetSec: spec.startOffsetSec + segmentDuration });

      if (spec.isGap) continue;

      const source = ctx.createBufferSource();
      source.buffer = spec.buffer;
      const gain = ctx.createGain();
      const fadeIn = Math.min(0.015, spec.buffer.duration / 4);
      const fadeOut = Math.min(0.02, spec.buffer.duration / 4);
      gain.gain.setValueAtTime(0, segStart);
      gain.gain.linearRampToValueAtTime(1, segStart + fadeIn);
      gain.gain.setValueAtTime(1, Math.max(segStart + fadeIn, segEnd - fadeOut));
      gain.gain.linearRampToValueAtTime(0, segEnd);
      source.connect(gain);
      gain.connect(this.master);
      source.start(segStart);
      source.stop(segEnd + 0.01);
      sources.push(source);
    }

    const last = segments[segments.length - 1];
    const totalDurationSec = last.endOffsetSec;
    const timelineDurationSec = totalDurationSec;
    const session: Session = {
      kind,
      ctxStartTime: startTime,
      totalDurationSec,
      segments,
      sources,
      timer: 0,
      timelineDurationSec,
    };
    this.session = session;

    this.emit({
      kind,
      phase: segments[0].phase,
      playing: true,
      positionSec: 0,
      durationSec: segments[0].endOffsetSec - segments[0].startOffsetSec,
      timelineSec: 0,
      timelineDurationSec,
      label: segments[0].label,
    });

    session.timer = window.setInterval(() => this.updateProgress(), 50);
  }

  private updateProgress(): void {
    const session = this.session;
    const ctx = this.ctx;
    if (!session || !ctx) return;
    const elapsed = Math.max(0, ctx.currentTime - session.ctxStartTime);

    if (elapsed >= session.totalDurationSec) {
      this.stopInternal();
      this.emit({ ...IDLE_PLAYBACK_STATE });
      return;
    }

    const segment =
      session.segments.find((item) => elapsed >= item.startOffsetSec && elapsed < item.endOffsetSec) ??
      session.segments[session.segments.length - 1];
    const positionInSegment = Math.min(segment.endOffsetSec - segment.startOffsetSec, Math.max(0, elapsed - segment.startOffsetSec));
    const segmentDuration = segment.endOffsetSec - segment.startOffsetSec;

    this.emit({
      kind: session.kind,
      phase: segment.phase,
      playing: true,
      positionSec: positionInSegment,
      durationSec: segmentDuration,
      timelineSec: elapsed,
      timelineDurationSec: session.timelineDurationSec,
      label: segment.label,
    });
  }

  /** Stop immediately. Safe to call when nothing is playing. */
  stop(): void {
    const wasActive = this.session !== null || this.state.playing;
    this.stopInternal();
    if (wasActive) this.emit({ ...IDLE_PLAYBACK_STATE });
  }

  private stopInternal(): void {
    const session = this.session;
    this.session = null;
    if (!session) return;
    window.clearInterval(session.timer);
    for (const source of session.sources) {
      try {
        source.onended = null;
        source.stop();
      } catch {
        // Already stopped or ended.
      }
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
    }
  }

  destroy(): void {
    this.stopInternal();
    this.listeners.clear();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.onVisibilityChange);
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
      this.master = null;
    }
  }
}

/** Shared player used by every view. */
export const player = new Player();
