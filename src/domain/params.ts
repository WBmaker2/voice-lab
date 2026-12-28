import type { EffectParams, Language, ParamKey } from "./types";

export const EFFECT_PARAM_KEYS: readonly ParamKey[] = [
  "rate",
  "robotMix",
  "robotHz",
  "echoMix",
  "echoMs",
  "echoFeedback",
  "highpassHz",
  "lowpassHz",
  "drive",
  "volume",
  "reverbMix",
  "reverbSec",
  "chorusMix",
  "chorusCents",
  "bandpassLowHz",
  "bandpassHighHz",
  "bodyShift",
  "pitchShift",
] as const;

/** Fields added after share-code v1; older stored data and links omit them. */
export const V2_PARAM_KEYS: readonly ParamKey[] = ["bodyShift", "pitchShift"] as const;
export const LEGACY_PARAM_KEYS: readonly ParamKey[] = EFFECT_PARAM_KEYS.filter(
  (key) => !V2_PARAM_KEYS.includes(key),
) as readonly ParamKey[];

export const DEFAULT_EFFECT_PARAMS: EffectParams = Object.freeze({
  rate: 1,
  robotMix: 0,
  robotHz: 45,
  echoMix: 0,
  echoMs: 200,
  echoFeedback: 0.2,
  highpassHz: 0,
  lowpassHz: 0,
  drive: 0,
  volume: 1,
  reverbMix: 0,
  reverbSec: 1.5,
  chorusMix: 0,
  chorusCents: 16,
  bandpassLowHz: 0,
  bandpassHighHz: 0,
  bodyShift: 0,
  pitchShift: 0,
});

type Range = { min: number; max: number; off?: boolean };

/** Every field's allowed range. `off: true` means 0 disables the effect. */
export const PARAM_RANGES: Record<ParamKey, Range> = {
  rate: { min: 0.6, max: 1.8 },
  robotMix: { min: 0, max: 1 },
  robotHz: { min: 30, max: 80 },
  echoMix: { min: 0, max: 1 },
  echoMs: { min: 20, max: 600 },
  echoFeedback: { min: 0, max: 0.7 },
  highpassHz: { min: 80, max: 1200, off: true },
  lowpassHz: { min: 500, max: 12000, off: true },
  drive: { min: 1, max: 5, off: true },
  volume: { min: 0, max: 1 },
  reverbMix: { min: 0, max: 1 },
  reverbSec: { min: 0.2, max: 4 },
  chorusMix: { min: 0, max: 1 },
  chorusCents: { min: 0, max: 40 },
  bandpassLowHz: { min: 80, max: 1200, off: true },
  bandpassHighHz: { min: 500, max: 12000, off: true },
  bodyShift: { min: -1, max: 1 },
  pitchShift: { min: -5, max: 5 },
};

function clampNumber(value: number, fallback: number, range: Range): number {
  if (!Number.isFinite(value)) return fallback;
  if (range.off) {
    if (value <= 0) return 0;
    return Math.min(range.max, Math.max(range.min, value));
  }
  return Math.min(range.max, Math.max(range.min, value));
}

/**
 * Fill omitted fields with defaults, ignore unknown keys, and clamp all values
 * into their documented ranges.
 */
export function clampParams(input: Partial<EffectParams> | null | undefined): EffectParams {
  const source = (input ?? {}) as Record<string, unknown>;
  const out = { ...DEFAULT_EFFECT_PARAMS };
  for (const key of EFFECT_PARAM_KEYS) {
    const raw = source[key];
    if (raw === undefined) continue;
    const fallback = DEFAULT_EFFECT_PARAMS[key];
    const numeric = typeof raw === "number" ? raw : fallback;
    out[key] = clampNumber(numeric, fallback, PARAM_RANGES[key]);
  }
  return out;
}

/** Strict validation used for shared codes and persisted custom values. */
export function isValidParamsStrict(value: unknown): value is EffectParams {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  for (const key of EFFECT_PARAM_KEYS) {
    const raw = record[key];
    if (typeof raw !== "number" || !Number.isFinite(raw)) return false;
    const range = PARAM_RANGES[key];
    if (range.off) {
      if (raw === 0) continue;
      if (raw < range.min || raw > range.max) return false;
    } else if (raw < range.min || raw > range.max) {
      return false;
    }
  }
  return true;
}

/**
 * Upgrade params saved by an older app version: the v1 keys must all be
 * valid, while v2-only keys may be missing (defaults are filled in).
 */
export function upgradeStoredParams(value: unknown): EffectParams | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  for (const key of EFFECT_PARAM_KEYS) {
    const raw = record[key];
    if (raw === undefined) {
      if (V2_PARAM_KEYS.includes(key)) continue;
      return null;
    }
    if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
    const range = PARAM_RANGES[key];
    if (range.off) {
      if (raw !== 0 && (raw < range.min || raw > range.max)) return null;
    } else if (raw < range.min || raw > range.max) {
      return null;
    }
  }
  return clampParams(record as Partial<EffectParams>);
}

export function cloneParams(params: EffectParams): EffectParams {
  return { ...params };
}

export function paramsEqual(a: EffectParams, b: EffectParams): boolean {
  return EFFECT_PARAM_KEYS.every((key) => Math.abs(a[key] - b[key]) < 1e-9);
}

/**
 * Fixed-point scale per field so the share code can stay dot-delimited while
 * still carrying decimals: e.g. rate 1.70 -> 170, volume 0.82 -> 82,
 * drive 2.5 -> 25, reverbSec 2.8 -> 28.
 */
export const SHARE_SCALES: Record<ParamKey, number> = {
  rate: 100,
  robotMix: 100,
  robotHz: 1,
  echoMix: 100,
  echoMs: 1,
  echoFeedback: 100,
  highpassHz: 1,
  lowpassHz: 1,
  drive: 10,
  volume: 100,
  reverbMix: 100,
  reverbSec: 100,
  chorusMix: 100,
  chorusCents: 1,
  bandpassLowHz: 1,
  bandpassHighHz: 1,
  bodyShift: 100,
  pitchShift: 10,
};

const FX_VERSION = "2";
const FX_VERSION_LEGACY = "1";

/** Encode only effect parameters as dot-separated scaled integers (v2, 18 fields). */
export function encodeFx(params: Partial<EffectParams>): string {
  const safe = clampParams(params);
  const numbers = EFFECT_PARAM_KEYS.map((key) => String(Math.round(safe[key] * SHARE_SCALES[key])));
  return [FX_VERSION, ...numbers].join(".");
}

/**
 * Decode `#fx=...` or `fx=...` or the raw code. Version 2 carries all 18 fields;
 * version 1 links (16 fields) still decode with body/pitch defaults. Negative
 * values (bodyShift/pitchShift) use a leading "-" before the scaled magnitude.
 */
export function decodeFx(hash: string): EffectParams | null {
  if (typeof hash !== "string") return null;
  let raw = hash.trim();
  if (raw.startsWith("#")) raw = raw.slice(1);
  if (raw.startsWith("fx=")) raw = raw.slice(3);
  if (raw.startsWith("#")) raw = raw.slice(1);

  const parts = raw.split(".");
  const version = parts[0];
  if (version !== FX_VERSION && version !== FX_VERSION_LEGACY) return null;
  const keys = version === FX_VERSION_LEGACY ? LEGACY_PARAM_KEYS : EFFECT_PARAM_KEYS;
  if (parts.length !== keys.length + 1) return null;

  const out: Partial<EffectParams> = {};
  for (let i = 0; i < keys.length; i += 1) {
    const token = parts[i + 1];
    if (token === "" || !/^-?\d+$/.test(token)) return null;
    const scaled = Number(token);
    if (!Number.isSafeInteger(scaled)) return null;
    const key = keys[i];
    const num = scaled / SHARE_SCALES[key];
    const range = PARAM_RANGES[key];
    if (range.off) {
      if (num !== 0 && (num < range.min || num > range.max)) return null;
    } else if (num < range.min || num > range.max) {
      return null;
    }
    out[key] = num;
  }
  return clampParams(out);
}

/** Build the shareable URL for a set of parameters. */
export function buildShareUrl(params: EffectParams, locationLike: Pick<Location, "origin" | "pathname">): string {
  return `${locationLike.origin}${locationLike.pathname}#fx=${encodeFx(params)}`;
}

/**
 * Map the lab's single "tone" slider (-1 = low, +1 = high) to the filter fields.
 * 0 turns both filters off. The two ends are exponential so small moves near 0
 * do not jump straight to an extreme.
 */
export function toneToFilters(tone: number): Pick<EffectParams, "highpassHz" | "lowpassHz"> {
  const t = Math.min(1, Math.max(-1, Number.isFinite(tone) ? tone : 0));
  if (Math.abs(t) < 0.04) return { highpassHz: 0, lowpassHz: 0 };
  if (t > 0) {
    const hp = Math.round(100 * Math.pow(1200 / 100, t));
    return { highpassHz: Math.min(1200, Math.max(100, hp)), lowpassHz: 0 };
  }
  const lp = Math.round(800 * Math.pow(6000 / 800, 1 + t));
  return { highpassHz: 0, lowpassHz: Math.min(6000, Math.max(800, lp)) };
}

/** Approximate inverse of toneToFilters for showing a loaded preset on the slider. */
export function filtersToTone(params: Pick<EffectParams, "highpassHz" | "lowpassHz">): number {
  if (params.highpassHz > 0) {
    const t = Math.log(params.highpassHz / 100) / Math.log(1200 / 100);
    return Math.min(1, Math.max(0.05, Math.round(t * 100) / 100));
  }
  if (params.lowpassHz > 0) {
    const t = Math.log(params.lowpassHz / 800) / Math.log(6000 / 800) - 1;
    return Math.min(-0.05, Math.max(-1, Math.round(t * 100) / 100));
  }
  return 0;
}

function formatInt(value: number): string {
  return Math.round(value).toLocaleString("ko-KR");
}

function formatCompactNumber(value: number): string {
  return String(Number(value.toFixed(3)));
}

export function formatRate(rate: number): string {
  return `×${rate.toFixed(2)}`;
}

export function formatPercent(mix: number): string {
  return `${Math.round(mix * 100)}%`;
}

/** Human-readable parameter chips used in result, lab and export cards. */
export function describeParamChips(params: EffectParams, language: Language = "ko"): string[] {
  const p = clampParams(params);
  if (language === "en") {
    const chipsEn: string[] = [`Rate/pitch ${formatRate(p.rate)}`];
    if (p.robotMix > 0) chipsEn.push(`Robot wobble ${formatPercent(p.robotMix)} · ${formatInt(p.robotHz)}Hz`);
    if (p.bandpassLowHz > 0 && p.bandpassHighHz > p.bandpassLowHz) {
      chipsEn.push(`Band-pass ${formatInt(p.bandpassLowHz)}–${formatInt(p.bandpassHighHz)}Hz`);
    }
    if (p.highpassHz > 0) chipsEn.push(`High-pass ${formatInt(p.highpassHz)}Hz`);
    if (p.lowpassHz > 0) chipsEn.push(`Low-pass ${formatInt(p.lowpassHz)}Hz`);
    if (p.drive > 0) chipsEn.push(`Drive ${formatCompactNumber(p.drive)}`);
    if (p.echoMix > 0) {
      chipsEn.push(`Echo ${formatPercent(p.echoMix)} · ${formatInt(p.echoMs)}ms · Feedback ${formatPercent(p.echoFeedback)}`);
    }
    if (p.reverbMix > 0) chipsEn.push(`Reverb ${formatPercent(p.reverbMix)} · ${formatCompactNumber(p.reverbSec)}s`);
    if (p.chorusMix > 0 && p.chorusCents > 0) {
      chipsEn.push(`Chorus ${formatPercent(p.chorusMix)} · ±${formatCompactNumber(p.chorusCents)} cents`);
    }
    if (Math.abs(p.bodyShift) >= 0.04) {
      chipsEn.push(p.bodyShift < 0 ? `Body larger ${formatPercent(Math.abs(p.bodyShift))}` : `Body smaller ${formatPercent(p.bodyShift)}`);
    }
    if (Math.abs(p.pitchShift) >= 0.05) {
      chipsEn.push(`Pitch ${p.pitchShift > 0 ? "+" : ""}${p.pitchShift.toFixed(1)} st`);
    }
    if (p.volume < 0.995) chipsEn.push(`Volume ${formatPercent(p.volume)}`);
    return chipsEn;
  }
  const chips: string[] = [`속도/높이 ${formatRate(p.rate)}`];
  if (p.robotMix > 0) chips.push(`로봇 변조 ${formatPercent(p.robotMix)} · ${formatInt(p.robotHz)}Hz`);
  if (p.bandpassLowHz > 0 && p.bandpassHighHz > p.bandpassLowHz) {
    chips.push(`밴드패스 ${formatInt(p.bandpassLowHz)}~${formatInt(p.bandpassHighHz)}Hz`);
  }
  if (p.highpassHz > 0) chips.push(`하이패스 ${formatInt(p.highpassHz)}Hz`);
  if (p.lowpassHz > 0) chips.push(`로우패스 ${formatInt(p.lowpassHz)}Hz`);
  if (p.drive > 0) chips.push(`왜곡 drive ${formatCompactNumber(p.drive)}`);
  if (p.echoMix > 0) {
    chips.push(`에코 ${formatPercent(p.echoMix)} · ${formatInt(p.echoMs)}ms · 되돌림 ${formatPercent(p.echoFeedback)}`);
  }
  if (p.reverbMix > 0) chips.push(`리버브 ${formatPercent(p.reverbMix)} · ${formatCompactNumber(p.reverbSec)}초`);
  if (p.chorusMix > 0 && p.chorusCents > 0) {
    chips.push(`합창 ${formatPercent(p.chorusMix)} · ±${formatCompactNumber(p.chorusCents)}센트`);
  }
  if (Math.abs(p.bodyShift) >= 0.04) {
    chips.push(p.bodyShift < 0 ? `바디 크게 ${formatPercent(Math.abs(p.bodyShift))}` : `바디 작게 ${formatPercent(p.bodyShift)}`);
  }
  if (Math.abs(p.pitchShift) >= 0.05) {
    chips.push(`피치 ${p.pitchShift > 0 ? "+" : ""}${p.pitchShift.toFixed(1)}반음`);
  }
  if (p.volume < 0.995) chips.push(`음량 ${formatPercent(p.volume)}`);
  return chips;
}

/** Explanation lines for custom lab params (and shared codes). */
export function describeCustomParams(params: EffectParams, language: Language = "ko"): [string, string, string] {
  const p = clampParams(params);
  if (language === "en") {
    const speedLineEn =
      Math.abs(p.rate - 1) < 0.005
        ? "Speed and pitch stay the same, so the pace and pitch of speech are unchanged."
        : p.rate > 1
          ? `Speed/pitch is raised to ${formatRate(p.rate)}, so it sounds higher and faster. The clip also becomes about ${(1 / p.rate).toFixed(2)}× as long.`
          : `Speed/pitch is lowered to ${formatRate(p.rate)}, so it sounds lower and slower. The clip becomes about ${(1 / p.rate).toFixed(2)}× as long.`;
    const motionPartsEn: string[] = [];
    if (p.robotMix > 0) motionPartsEn.push(`Robot wobble ${formatPercent(p.robotMix)} at ${formatInt(p.robotHz)}Hz makes the amplitude tremble regularly.`);
    if (p.echoMix > 0) motionPartsEn.push(`Echo ${formatPercent(p.echoMix)} (${formatInt(p.echoMs)}ms, feedback ${formatPercent(p.echoFeedback)}) is mixed in.`);
    if (p.reverbMix > 0) motionPartsEn.push(`${formatCompactNumber(p.reverbSec)}s reverb is mixed at ${formatPercent(p.reverbMix)}.`);
    if (p.chorusMix > 0 && p.chorusCents > 0) motionPartsEn.push(`Chorus voices at ±${formatCompactNumber(p.chorusCents)} cents are added at ${formatPercent(p.chorusMix)}.`);
    const motionLineEn = motionPartsEn.length > 0 ? motionPartsEn.join(" ") : "No amplitude wobble, echo, reverb or chorus is added.";
    const tonePartsEn: string[] = [];
    if (Math.abs(p.bodyShift) >= 0.04) {
      tonePartsEn.push(
        p.bodyShift < 0
          ? `Body resonance is enlarged, adding warmth and weight (${formatPercent(Math.abs(p.bodyShift))}).`
          : `Body resonance is narrowed, making the voice smaller and lighter (${formatPercent(p.bodyShift)}).`,
      );
    }
    if (Math.abs(p.pitchShift) >= 0.05) {
      tonePartsEn.push(`Pitch is shifted by ${p.pitchShift > 0 ? "+" : ""}${p.pitchShift.toFixed(1)} semitones without changing the length.`);
    }
    if (p.bandpassLowHz > 0 && p.bandpassHighHz > p.bandpassLowHz) {
      tonePartsEn.push(`A ${formatInt(p.bandpassLowHz)}–${formatInt(p.bandpassHighHz)}Hz band-pass keeps only the middle band.`);
    }
    if (p.highpassHz > 0) tonePartsEn.push(`Sounds below ${formatInt(p.highpassHz)}Hz are reduced.`);
    if (p.lowpassHz > 0) tonePartsEn.push(`Sounds above ${formatInt(p.lowpassHz)}Hz are reduced.`);
    if (p.drive > 0) tonePartsEn.push(`Gentle distortion (drive ${formatCompactNumber(p.drive)}) is added.`);
    if (tonePartsEn.length === 0) tonePartsEn.push("No tone filter is used.");
    if (p.volume < 0.995) tonePartsEn.push(`Output volume is set to ${formatPercent(p.volume)}.`);
    return [speedLineEn, motionLineEn, tonePartsEn.join(" ")];
  }

  let speedLine: string;
  if (Math.abs(p.rate - 1) < 0.005) {
    speedLine = "속도와 높이는 그대로예요. 말하는 빠르기와 목소리 높이가 유지돼요.";
  } else if (p.rate > 1) {
    speedLine = `속도/높이를 ${formatRate(p.rate)}로 올려 높고 빠르게 들려요. 길이도 약 ${(1 / p.rate).toFixed(2)}배로 짧아져요.`;
  } else {
    speedLine = `속도/높이를 ${formatRate(p.rate)}로 내려 낮고 느리게 들려요. 길이도 약 ${(1 / p.rate).toFixed(2)}배로 길어져요.`;
  }

  const motionParts: string[] = [];
  if (p.robotMix > 0) {
    motionParts.push(`로봇 변조를 ${formatPercent(p.robotMix)}(${formatInt(p.robotHz)}Hz)로 걸어 진폭을 규칙적으로 떨리게 했어요.`);
  }
  if (p.echoMix > 0) {
    motionParts.push(`에코를 ${formatPercent(p.echoMix)}(${formatInt(p.echoMs)}ms, 되돌림 ${formatPercent(p.echoFeedback)}) 섞었어요.`);
  }
  if (p.reverbMix > 0) {
    motionParts.push(`${formatCompactNumber(p.reverbSec)}초 리버브를 ${formatPercent(p.reverbMix)} 섞었어요.`);
  }
  if (p.chorusMix > 0 && p.chorusCents > 0) {
    motionParts.push(`±${formatCompactNumber(p.chorusCents)}센트 합창 성부를 ${formatPercent(p.chorusMix)} 더했어요.`);
  }
  const motionLine = motionParts.length > 0 ? motionParts.join(" ") : "진폭 변조나 에코, 리버브, 합창은 넣지 않았어요.";

  const toneParts: string[] = [];
  if (Math.abs(p.bodyShift) >= 0.04) {
    toneParts.push(
      p.bodyShift < 0
        ? `몸통 울림(바디)을 키워 목소리에 묵직함과 따뜻함을 더했어요(${formatPercent(Math.abs(p.bodyShift))}).`
        : `몸통 울림(바디)을 줄여 목소리를 가늘고 작게 만들었어요(${formatPercent(p.bodyShift)}).`,
    );
  }
  if (Math.abs(p.pitchShift) >= 0.05) {
    toneParts.push(`길이는 그대로 두고 음높이만 ${p.pitchShift > 0 ? "+" : ""}${p.pitchShift.toFixed(1)}반음 옮겼어요.`);
  }
  if (p.bandpassLowHz > 0 && p.bandpassHighHz > p.bandpassLowHz) {
    toneParts.push(`${formatInt(p.bandpassLowHz)}~${formatInt(p.bandpassHighHz)}Hz 밴드패스로 중간 대역을 남겼어요.`);
  }
  if (p.highpassHz > 0) toneParts.push(`${formatInt(p.highpassHz)}Hz보다 낮은 소리를 덜어냈어요.`);
  if (p.lowpassHz > 0) toneParts.push(`${formatInt(p.lowpassHz)}Hz보다 높은 소리를 줄였어요.`);
  if (p.drive > 0) toneParts.push(`왜곡(drive ${formatCompactNumber(p.drive)})을 더했어요.`);
  if (toneParts.length === 0) toneParts.push("톤 필터는 쓰지 않았어요.");
  if (p.volume < 0.995) toneParts.push(`음량은 ${formatPercent(p.volume)}로 맞췄어요.`);
  const toneLine = toneParts.join(" ");

  return [speedLine, motionLine, toneLine];
}
