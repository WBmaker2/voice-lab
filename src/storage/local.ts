import { clampParams, isValidParamsStrict } from "../domain/params";
import type { EffectParams, Settings, Theme } from "../domain/types";

export const SETTINGS_KEY = "voice-lab:v1:settings";
export const LAST_CUSTOM_KEY = "voice-lab:v1:lastCustom";

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  maxRecordSec: 10,
  volume: 0.7,
  reducedMotion: false,
  theme: "dark",
});

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    // Access can throw in privacy modes; behave as if storage is unavailable.
  }
  return null;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Parse and validate settings, falling back per field to defaults. */
export function parseSettings(raw: string | null): Settings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
  if (!parsed || typeof parsed !== "object") return { ...DEFAULT_SETTINGS };
  const record = parsed as Record<string, unknown>;

  const maxRecordSec = record.maxRecordSec === 5 ? 5 : 10;
  const volume =
    typeof record.volume === "number" && Number.isFinite(record.volume)
      ? clamp01(record.volume)
      : DEFAULT_SETTINGS.volume;
  const reducedMotion =
    typeof record.reducedMotion === "boolean" ? record.reducedMotion : DEFAULT_SETTINGS.reducedMotion;
  const theme: Theme = record.theme === "light" || record.theme === "dark" ? record.theme : DEFAULT_SETTINGS.theme;

  return { maxRecordSec, volume, reducedMotion, theme };
}

export function loadSettings(storage: StorageLike | null = defaultStorage()): Settings {
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    return parseSettings(storage.getItem(SETTINGS_KEY));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        maxRecordSec: settings.maxRecordSec === 5 ? 5 : 10,
        volume: clamp01(Number.isFinite(settings.volume) ? settings.volume : DEFAULT_SETTINGS.volume),
        reducedMotion: Boolean(settings.reducedMotion),
        theme: settings.theme === "light" ? "light" : "dark",
      }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Parse a stored lastCustom value. Corrupt, partial or out-of-range data -> null. */
export function parseLastCustom(raw: string | null): EffectParams | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isValidParamsStrict(parsed)) return null;
  return clampParams(parsed);
}

export function loadLastCustom(storage: StorageLike | null = defaultStorage()): EffectParams | null {
  if (!storage) return null;
  try {
    return parseLastCustom(storage.getItem(LAST_CUSTOM_KEY));
  } catch {
    return null;
  }
}

export function saveLastCustom(params: EffectParams, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    const safe = clampParams(params);
    storage.setItem(LAST_CUSTOM_KEY, JSON.stringify(safe));
    return true;
  } catch {
    return false;
  }
}

/** Remove only the two keys owned by Voice Lab. Never touches other app data. */
export function clearStoredData(storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(SETTINGS_KEY);
    storage.removeItem(LAST_CUSTOM_KEY);
    return true;
  } catch {
    return false;
  }
}
