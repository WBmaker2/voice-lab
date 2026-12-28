import { normalizePeak, peakOf } from "./peaks";
import type { StoryAmbience, StorySlotTiming } from "./types";

export const STORY_SLOT_COUNT = 4;
export const STORY_MAX_SEC = 30;
export const STORY_MIN_GAP_MS = 200;
export const STORY_MAX_GAP_MS = 1500;
export const STORY_DEFAULT_GAP_MS = 400;

export const STORY_AMBIENCES: Array<{ id: StoryAmbience; ko: string; en: string }> = [
  { id: "none", ko: "없음", en: "None" },
  { id: "rain", ko: "빗소리", en: "Rain" },
  { id: "wind", ko: "바람", en: "Wind" },
  { id: "fire", ko: "모닥불", en: "Campfire" },
];

export function ambienceLabel(kind: StoryAmbience, language: "ko" | "en" = "ko"): string {
  const found = STORY_AMBIENCES.find((item) => item.id === kind) ?? STORY_AMBIENCES[0];
  return language === "en" ? found.en : found.ko;
}

/** SRT timestamp: HH:MM:SS,mmm */
export function formatSrtTime(seconds: number): string {
  const ms = Math.max(0, Math.round((Number.isFinite(seconds) ? seconds : 0) * 1000));
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  const secs = Math.floor((ms % 60_000) / 1000);
  const millis = ms % 1000;
  const pad = (value: number, width = 2): string => String(value).padStart(width, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)},${pad(millis, 3)}`;
}

/** Build a valid .srt file from story timings (slots with an empty subtitle are skipped). */
export function buildStorySrt(timings: StorySlotTiming[], title?: string): string {
  const spoken = timings.filter((item) => item.subtitle.trim().length > 0);
  if (spoken.length === 0) return "";
  const blocks = spoken.map((item, index) => {
    const start = formatSrtTime(item.startSec);
    const end = formatSrtTime(Math.max(item.startSec + 0.2, item.endSec));
    return `${index + 1}\n${start} --> ${end}\n${item.subtitle.trim()}`;
  });
  void title;
  return `${blocks.join("\n\n")}\n`;
}

export type StoryTimingPlan = {
  timings: Array<{ index: number; startSec: number; endSec: number }>;
  rawTotalSec: number;
  totalSec: number;
  trimmed: boolean;
};

/** Lay out slot durations with gaps and cap the scene at STORY_MAX_SEC. */
export function planStoryTimings(durations: number[], gapMs: number): StoryTimingPlan {
  const gapSec = Math.max(0, gapMs) / 1000;
  const timings: StoryTimingPlan["timings"] = [];
  let cursor = 0;
  for (let i = 0; i < durations.length; i += 1) {
    const rawDuration = Math.max(0, durations[i] || 0);
    const startSec = cursor;
    const endSec = Math.min(STORY_MAX_SEC, startSec + rawDuration);
    timings.push({ index: i, startSec, endSec: Math.max(startSec, endSec) });
    cursor = endSec + (i < durations.length - 1 ? gapSec : 0);
  }
  const rawTotalSec = timings.reduce((max, item) => Math.max(max, item.endSec), 0);
  // When the last slot alone exceeds the cap, cursor may run past STORY_MAX_SEC.
  // Recompute the raw total without the cap for the "trimmed" notice.
  let rawCursor = 0;
  for (let i = 0; i < durations.length; i += 1) {
    rawCursor += Math.max(0, durations[i] || 0);
    if (i < durations.length - 1) rawCursor += gapSec;
  }
  return { timings, rawTotalSec: Math.max(rawTotalSec, rawCursor), totalSec: rawTotalSec, trimmed: rawCursor > STORY_MAX_SEC + 1e-6 };
}

function createRandom(seed: number): () => number {
  let state = seed >>> 0 || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0xffffffff;
  };
}

/**
 * Synthesized background ambience (mono Float32Array). Deterministic so unit
 * tests and renders stay repeatable; mixed at a low level beneath the voices.
 */
export function generateAmbience(
  kind: StoryAmbience,
  seconds: number,
  sampleRate = 44100,
  seed = 0x51f15e,
): Float32Array {
  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
  const length = Math.max(0, Math.ceil((Number.isFinite(seconds) ? seconds : 0) * safeRate));
  const out = new Float32Array(length);
  if (kind === "none" || length === 0) return out;
  const random = createRandom(seed + kind.length * 977);
  const twoPi = Math.PI * 2;

  if (kind === "rain") {
    let lp = 0;
    let hp = 0;
    for (let i = 0; i < length; i += 1) {
      const white = random() * 2 - 1;
      // Soft high-passed hiss plus gentle low-pass to avoid harsh fizz.
      lp += 0.35 * (white - lp);
      hp += 0.08 * (lp - hp);
      const drop = random() < 0.0006 ? (0.25 + random() * 0.5) * (random() < 0.5 ? -1 : 1) : 0;
      out[i] = (lp - hp) * 0.55 + drop;
    }
    // Normalise softly to avoid clipping.
    let peak = 0;
    for (let i = 0; i < length; i += 1) peak = Math.max(peak, Math.abs(out[i]));
    if (peak > 0.8) {
      const scale = 0.8 / peak;
      for (let i = 0; i < length; i += 1) out[i] *= scale;
    }
    return out;
  }

  if (kind === "wind") {
    let brown = 0;
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const white = random() * 2 - 1;
      brown = Math.max(-1, Math.min(1, brown * 0.985 + white * 0.05));
      lp += 0.04 * (brown - lp);
      const t = i / safeRate;
      const swell = 0.55 + 0.45 * Math.sin(twoPi * 0.13 * t) * Math.sin(twoPi * 0.31 * t + 0.7);
      out[i] = lp * 1.6 * swell;
    }
    let peak = 0;
    for (let i = 0; i < length; i += 1) peak = Math.max(peak, Math.abs(out[i]));
    if (peak > 0.8) {
      const scale = 0.8 / peak;
      for (let i = 0; i < length; i += 1) out[i] *= scale;
    }
    return out;
  }

  // Campfire: low rumble plus sparse crackles with short decays.
  let brown = 0;
  let lp = 0;
  let crackle = 0;
  for (let i = 0; i < length; i += 1) {
    const white = random() * 2 - 1;
    brown = Math.max(-1, Math.min(1, brown * 0.97 + white * 0.07));
    lp += 0.06 * (brown - lp);
    if (random() < 0.00035) crackle = 0.6 + random() * 0.5;
    crackle *= 0.994;
    const pop = random() < 0.0008 ? (random() * 2 - 1) * 0.3 : 0;
    out[i] = lp * 1.25 + crackle * (random() * 2 - 1) * 0.28 + pop;
  }
  let peak = 0;
  for (let i = 0; i < length; i += 1) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0.85) {
    const scale = 0.85 / peak;
    for (let i = 0; i < length; i += 1) out[i] *= scale;
  }
  return out;
}

/** Mix synthesized ambience under an existing AudioBuffer (in place). */
export function mixAmbienceIntoBuffer(
  buffer: AudioBuffer,
  kind: StoryAmbience,
  level = 0.11,
  sampleRate = 44100,
): void {
  if (kind === "none") return;
  const ambience = generateAmbience(kind, buffer.length / (sampleRate || 44100), sampleRate);
  const count = Math.min(buffer.length, ambience.length);
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < count; i += 1) {
      data[i] += ambience[i] * level;
    }
  }
  if (peakOf(buffer) > 0.89) normalizePeak(buffer, -1);
}
