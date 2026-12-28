import { describe, expect, it } from "vitest";
import { parseChangelog } from "../../src/domain/changelog";
import { DEFAULT_EFFECT_PARAMS, encodeFx } from "../../src/domain/params";
import { getPreset } from "../../src/domain/presets";
import {
  DEFAULT_SETTINGS,
  LAST_CUSTOM_KEY,
  SETTINGS_KEY,
  clearStoredData,
  loadLastCustom,
  loadSettings,
  parseLastCustom,
  parseSettings,
  saveLastCustom,
  saveSettings,
} from "../../src/storage/local";
import { createMemoryStorage } from "./helpers";

describe("settings storage", () => {
  it("returns defaults when nothing is stored", () => {
    const storage = createMemoryStorage();
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({ maxRecordSec: 10, volume: 0.7, reducedMotion: false, theme: "dark" });
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("saves and restores settings under the single settings key", () => {
    const storage = createMemoryStorage();
    const custom = { maxRecordSec: 5 as const, volume: 0.4, reducedMotion: true, theme: "light" as const };
    expect(saveSettings(custom, storage)).toBe(true);
    expect(Array.from(storage.map.keys())).toEqual([SETTINGS_KEY]);
    expect(loadSettings(storage)).toEqual(custom);
  });

  it("falls back to defaults on corrupt JSON", () => {
    expect(parseSettings("{not-json")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("[]")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("null")).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(createMemoryStorage({ [SETTINGS_KEY]: "broken" }))).toEqual(DEFAULT_SETTINGS);
  });

  it("validates and merges fields individually", () => {
    expect(parseSettings(JSON.stringify({ maxRecordSec: 7, volume: 4, theme: "neon", reducedMotion: "yes" }))).toEqual({
      ...DEFAULT_SETTINGS,
      volume: 1,
    });
    expect(parseSettings(JSON.stringify({ maxRecordSec: 5, volume: -2 }))).toEqual({
      ...DEFAULT_SETTINGS,
      maxRecordSec: 5,
      volume: 0,
    });
    expect(parseSettings(JSON.stringify({ theme: "light" }))).toEqual({ ...DEFAULT_SETTINGS, theme: "light" });
    expect(parseSettings(JSON.stringify({ maxRecordSec: 10, volume: 0.25, reducedMotion: false, theme: "dark" }))).toEqual({
      maxRecordSec: 10,
      volume: 0.25,
      reducedMotion: false,
      theme: "dark",
    });
  });

  it("survives storage that throws", () => {
    const broken = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
      removeItem() {
        throw new Error("blocked");
      },
    };
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
    expect(saveSettings(DEFAULT_SETTINGS, broken)).toBe(false);
    expect(loadLastCustom(broken)).toBeNull();
    expect(saveLastCustom(DEFAULT_EFFECT_PARAMS, broken)).toBe(false);
    expect(clearStoredData(broken)).toBe(false);
  });
});

describe("lastCustom storage", () => {
  it("returns null when absent and round-trips a full param object", () => {
    const storage = createMemoryStorage();
    expect(loadLastCustom(storage)).toBeNull();
    expect(parseLastCustom(null)).toBeNull();
    const custom = { ...getPreset("cave").params, rate: 1.25, volume: 0.65 };
    expect(saveLastCustom(custom, storage)).toBe(true);
    expect(loadLastCustom(storage)).toEqual(custom);
    expect(Array.from(storage.map.keys())).toEqual([LAST_CUSTOM_KEY]);
  });

  it("rejects corrupt JSON, partial objects and out-of-range values", () => {
    expect(parseLastCustom("{broken")).toBeNull();
    expect(parseLastCustom("{}")).toBeNull();
    expect(parseLastCustom(JSON.stringify({ ...DEFAULT_EFFECT_PARAMS, rate: 3 }))).toBeNull();
    expect(parseLastCustom(JSON.stringify({ ...DEFAULT_EFFECT_PARAMS, echoFeedback: 0.9 }))).toBeNull();
    const { rate: _rate, ...partial } = DEFAULT_EFFECT_PARAMS;
    void _rate;
    expect(parseLastCustom(JSON.stringify(partial))).toBeNull();
    expect(parseLastCustom(JSON.stringify(DEFAULT_EFFECT_PARAMS))).toEqual(DEFAULT_EFFECT_PARAMS);
  });

  it("writes only the two documented keys and clears only those", () => {
    const storage = createMemoryStorage({ "some-other-app": "keep me" });
    saveSettings(DEFAULT_SETTINGS, storage);
    saveLastCustom(DEFAULT_EFFECT_PARAMS, storage);
    expect(Array.from(storage.map.keys()).sort()).toEqual([LAST_CUSTOM_KEY, SETTINGS_KEY, "some-other-app"].sort());
    expect(clearStoredData(storage)).toBe(true);
    expect(Array.from(storage.map.keys())).toEqual(["some-other-app"]);
  });

  it("never persists audio, filenames or waveform data", () => {
    const storage = createMemoryStorage();
    saveSettings(DEFAULT_SETTINGS, storage);
    saveLastCustom({ ...DEFAULT_EFFECT_PARAMS, rate: 1.2 }, storage);
    const allValues = Array.from(storage.map.values()).join("\n");
    expect(allValues).not.toContain("audio");
    expect(allValues).not.toContain("original");
    expect(allValues).not.toContain("filename");
    expect(allValues).not.toContain(getPreset("robot").params.rate.toString().repeat(4));
    expect(encodeFx(DEFAULT_EFFECT_PARAMS).startsWith("1.")).toBe(true);
  });
});

describe("changelog parser", () => {
  it("parses date sections, nested bullets and inline markdown safely", () => {
    const entries = parseChangelog(
      [
        "# 업데이트 내역",
        "",
        "## 2026-12-29",
        "- **새 기능**을 추가했습니다.",
        "  - `WAV` 저장과 공유 링크",
        "- 두 번째 항목",
        "",
        "## 2026-12-28",
        "- 첫 기록 [링크](https://example.test)",
      ].join("\n"),
    );
    expect(entries).toHaveLength(2);
    expect(entries[0].date).toBe("2026-12-29");
    expect(entries[0].items).toEqual([
      { text: "새 기능을 추가했습니다.", depth: 0 },
      { text: "WAV 저장과 공유 링크", depth: 1 },
      { text: "두 번째 항목", depth: 0 },
    ]);
    expect(entries[1].items[0].text).toBe("첫 기록 링크");
    expect(parseChangelog("")).toEqual([]);
  });
});
