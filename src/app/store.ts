import { setLanguage } from "../i18n";
import { player } from "../audio/player";
import { DEFAULT_EFFECT_PARAMS, cloneParams } from "../domain/params";
import type {
  ClipState,
  ClipSource,
  ComparisonPin,
  DuoLine,
  DuoState,
  EffectParams,
  Settings,
  Theme,
} from "../domain/types";
import {
  DEFAULT_SETTINGS,
  clearStoredData,
  loadLastCustom,
  loadSettings,
  saveLastCustom,
  saveSettings,
} from "../storage/local";

export type LabBanner = {
  tone: "success" | "error" | "info";
  message: string;
};

export type MissionDraft = {
  missionId: string;
  observed: string;
  numbers: string;
  learned: string;
};

function emptyClip(): ClipState {
  return {
    original: null,
    fullOriginal: null,
    trimStartSec: 0,
    trimEndSec: 0,
    originalSource: null,
    originalName: undefined,
    durationSec: 0,
    presetId: null,
    customParams: null,
    result: null,
    resultParams: null,
    processing: false,
    warnings: [],
  };
}

function emptyLine(effect: DuoLine["effect"]): DuoLine {
  return { original: null, source: null, name: undefined, effect, warnings: [] };
}

function initialDuo(): DuoState {
  return {
    lineA: emptyLine({ kind: "original" }),
    lineB: emptyLine({ kind: "preset", presetId: "giant" }),
    result: null,
    resultInfo: null,
    processing: false,
  };
}

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#07101c" : "#eaf1f2");
}

/** Mirror the in-app "reduce motion" setting onto <html> for CSS. */
export function applyReducedMotionSetting(enabled: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.reducedMotion = enabled ? "true" : "false";
}

/** Mirror visual-only, stereo and language state onto <html>, and gate playback. */
export function applyModeSettings(settings: Settings): void {
  setLanguage(settings.language);
  player.setPlaybackEnabled(!settings.visualOnly);
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.visualOnly = settings.visualOnly ? "true" : "false";
  root.dataset.stereo = settings.stereo ? "true" : "false";
}

export type AppStore = {
  clip: ClipState;
  clipEpoch: number;
  settings: Settings;
  labDraft: EffectParams;
  labBanner: LabBanner | null;
  duo: DuoState;
  pins: ComparisonPin[];
  missionDraft: MissionDraft;
  ui: { autoStartRecord: boolean };
  resetClip(): void;
  resetResult(): void;
  installMainClip(input: {
    buffer: AudioBuffer;
    source: ClipSource;
    name?: string;
    warnings: string[];
  }): void;
  resetDuo(): void;
  updateLabDraft(next: EffectParams): void;
  rememberLabDraft(): void;
  addPin(input: { label: string; accentCode?: string; params: EffectParams; buffer: AudioBuffer }): boolean;
  removePin(id: string): void;
  clearPins(): void;
  updateSettings(patch: Partial<Settings>): Settings;
  resetStored(): void;
};

export function createStore(): AppStore {
  const settings = loadSettings();
  const lastCustom = loadLastCustom();
  applyTheme(settings.theme);
  applyReducedMotionSetting(settings.reducedMotion);
  applyModeSettings(settings);
  let pinCounter = 0;

  const store: AppStore = {
    clip: emptyClip(),
    clipEpoch: 0,
    settings,
    labDraft: cloneParams(lastCustom ?? DEFAULT_EFFECT_PARAMS),
    labBanner: null,
    duo: initialDuo(),
    pins: [],
    missionDraft: { missionId: "chipmunk-vs-giant", observed: "", numbers: "", learned: "" },
    ui: { autoStartRecord: false },

    resetClip() {
      player.stop();
      store.clipEpoch += 1;
      store.clip = emptyClip();
      store.duo = initialDuo();
      store.pins = [];
    },

    resetResult() {
      player.stop();
      store.clip.presetId = null;
      store.clip.customParams = null;
      store.clip.result = null;
      store.clip.resultParams = null;
      store.clip.processing = false;
    },

    installMainClip(input) {
      player.stop();
      store.clipEpoch += 1;
      store.clip = {
        ...emptyClip(),
        original: input.buffer,
        fullOriginal: input.buffer,
        trimStartSec: 0,
        trimEndSec: input.buffer.duration,
        originalSource: input.source,
        originalName: input.name,
        durationSec: input.buffer.duration,
        warnings: [...input.warnings],
      };
      // A new main clip starts a fresh dialogue workspace and comparison tray
      // so older voices cannot remain reachable after the user replaced them.
      store.duo = initialDuo();
      store.pins = [];
    },

    resetDuo() {
      player.stop();
      store.duo = initialDuo();
    },

    updateLabDraft(next) {
      store.labDraft = cloneParams(next);
    },

    rememberLabDraft() {
      saveLastCustom(store.labDraft);
    },

    addPin(input) {
      if (store.pins.length >= 2) return false;
      pinCounter += 1;
      store.pins = [
        ...store.pins,
        {
          id: `pin-${Date.now()}-${pinCounter}`,
          label: input.label,
          accentCode: input.accentCode ?? "custom",
          params: cloneParams(input.params),
          buffer: input.buffer,
        },
      ];
      return true;
    },

    removePin(id) {
      store.pins = store.pins.filter((pin) => pin.id !== id);
    },

    clearPins() {
      store.pins = [];
    },

    updateSettings(patch) {
      const s = store.settings;
      const next: Settings = {
        maxRecordSec: patch.maxRecordSec === 5 || patch.maxRecordSec === 10 ? patch.maxRecordSec : s.maxRecordSec,
        volume: typeof patch.volume === "number" ? Math.min(1, Math.max(0, patch.volume)) : s.volume,
        reducedMotion: typeof patch.reducedMotion === "boolean" ? patch.reducedMotion : s.reducedMotion,
        theme: patch.theme === "light" || patch.theme === "dark" ? patch.theme : s.theme,
        autoLevel: typeof patch.autoLevel === "boolean" ? patch.autoLevel : s.autoLevel,
        visualOnly: typeof patch.visualOnly === "boolean" ? patch.visualOnly : s.visualOnly,
        stereo: typeof patch.stereo === "boolean" ? patch.stereo : s.stereo,
        language: patch.language === "en" || patch.language === "ko" ? patch.language : s.language,
      };
      store.settings = next;
      saveSettings(next);
      applyTheme(next.theme);
      applyReducedMotionSetting(next.reducedMotion);
      applyModeSettings(next);
      player.setVolume(next.volume);
      return next;
    },

    resetStored() {
      clearStoredData();
      const defaults: Settings = { ...DEFAULT_SETTINGS };
      store.settings = defaults;
      applyTheme(defaults.theme);
      applyReducedMotionSetting(defaults.reducedMotion);
      applyModeSettings(defaults);
      player.setVolume(defaults.volume);
      store.labDraft = cloneParams(DEFAULT_EFFECT_PARAMS);
      store.labBanner = null;
    },
  };

  player.setVolume(settings.volume);
  return store;
}

/** Single in-memory store for the running app. */
export const store = createStore();

/** Reduce-motion preference combines the in-app setting and the OS setting. */
export function prefersReducedMotion(settings: Settings): boolean {
  if (settings.reducedMotion) return true;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }
  return false;
}
