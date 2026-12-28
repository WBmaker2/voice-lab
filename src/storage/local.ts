import { clampParams, upgradeStoredParams } from "../domain/params";
import type { EffectParams, Language, SavedPreset, Settings, Theme } from "../domain/types";

export const SETTINGS_KEY = "voice-lab:v1:settings";
export const LAST_CUSTOM_KEY = "voice-lab:v1:lastCustom";
export const MY_PRESETS_KEY = "voice-lab:v1:myPresets";
export const MAX_MY_PRESETS = 5;

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  maxRecordSec: 10,
  volume: 0.7,
  reducedMotion: false,
  theme: "dark",
  autoLevel: true,
  visualOnly: false,
  stereo: false,
  language: "ko",
  predictionMode: false,
  easyMode: false,
  saveProjects: false,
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
  const autoLevel = typeof record.autoLevel === "boolean" ? record.autoLevel : DEFAULT_SETTINGS.autoLevel;
  const visualOnly = typeof record.visualOnly === "boolean" ? record.visualOnly : DEFAULT_SETTINGS.visualOnly;
  const stereo = typeof record.stereo === "boolean" ? record.stereo : DEFAULT_SETTINGS.stereo;
  const language: Language =
    record.language === "en" || record.language === "ko" ? record.language : DEFAULT_SETTINGS.language;
  const predictionMode =
    typeof record.predictionMode === "boolean" ? record.predictionMode : DEFAULT_SETTINGS.predictionMode;
  const easyMode = typeof record.easyMode === "boolean" ? record.easyMode : DEFAULT_SETTINGS.easyMode;
  const saveProjects = typeof record.saveProjects === "boolean" ? record.saveProjects : DEFAULT_SETTINGS.saveProjects;

  return {
    maxRecordSec,
    volume,
    reducedMotion,
    theme,
    autoLevel,
    visualOnly,
    stereo,
    language,
    predictionMode,
    easyMode,
    saveProjects,
  };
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
        autoLevel: settings.autoLevel !== false,
        visualOnly: Boolean(settings.visualOnly),
        stereo: Boolean(settings.stereo),
        language: settings.language === "en" ? "en" : "ko",
        predictionMode: Boolean(settings.predictionMode),
        easyMode: Boolean(settings.easyMode),
        saveProjects: Boolean(settings.saveProjects),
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
  return upgradeStoredParams(parsed);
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

export function parseMyPresets(raw: string | null): SavedPreset[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const result: SavedPreset[] = [];
  for (const item of parsed) {
    if (result.length >= MAX_MY_PRESETS) break;
    if (!item || typeof item !== "object") continue;
    const record = item as { name?: unknown; params?: unknown };
    const params = upgradeStoredParams(record.params);
    if (!params) continue;
    const name =
      typeof record.name === "string" && record.name.trim().length > 0
        ? record.name.trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 30)
        : `내 설정 ${result.length + 1}`;
    result.push({ name, params });
  }
  return result;
}

export function loadMyPresets(storage: StorageLike | null = defaultStorage()): SavedPreset[] {
  if (!storage) return [];
  try {
    return parseMyPresets(storage.getItem(MY_PRESETS_KEY));
  } catch {
    return [];
  }
}

export function saveMyPresets(presets: SavedPreset[], storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    const safe = presets.slice(0, MAX_MY_PRESETS).map((preset, index) => ({
      name: preset.name.trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 30) || `내 설정 ${index + 1}`,
      params: clampParams(preset.params),
    }));
    storage.setItem(MY_PRESETS_KEY, JSON.stringify(safe));
    return true;
  } catch {
    return false;
  }
}

/** Remove only the keys owned by Voice Lab (settings, last custom, saved lab presets). */
export function clearStoredData(storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(SETTINGS_KEY);
    storage.removeItem(LAST_CUSTOM_KEY);
    storage.removeItem(MY_PRESETS_KEY);
    return true;
  } catch {
    return false;
  }
}
