import { describe, expect, it } from "vitest";
import { parseChangelog } from "../../src/domain/changelog";
import { DEFAULT_EFFECT_PARAMS, encodeFx } from "../../src/domain/params";
import { getPreset } from "../../src/domain/presets";
import {
  DEFAULT_SETTINGS,
  LAST_CUSTOM_KEY,
  MAX_MY_PRESETS,
  MY_PRESETS_KEY,
  SETTINGS_KEY,
  clearStoredData,
  loadLastCustom,
  loadMyPresets,
  loadSettings,
  parseLastCustom,
  parseMyPresets,
  parseSettings,
  saveLastCustom,
  saveMyPresets,
  saveSettings,
} from "../../src/storage/local";
import { createMemoryStorage } from "./helpers";

describe("settings storage", () => {
  it("returns defaults when nothing is stored", () => {
    const storage = createMemoryStorage();
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({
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
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("saves and restores settings under the single settings key", () => {
    const storage = createMemoryStorage();
    const custom = {
      maxRecordSec: 5 as const,
      volume: 0.4,
      reducedMotion: true,
      theme: "light" as const,
      autoLevel: false,
      visualOnly: true,
      stereo: true,
      language: "en" as const,
      predictionMode: true,
      easyMode: true,
      saveProjects: true,
    };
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

  it("validates, merges fields individually and migrates older settings", () => {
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
    // v1 settings written before the 2nd improvement round have no new fields.
    expect(
      parseSettings(JSON.stringify({ maxRecordSec: 10, volume: 0.25, reducedMotion: false, theme: "dark" })),
    ).toEqual({
      maxRecordSec: 10,
      volume: 0.25,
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
    expect(
      parseSettings(
        JSON.stringify({
          autoLevel: false,
          visualOnly: "yes",
          stereo: 1,
          language: "fr",
          theme: "light",
          predictionMode: "yes",
          easyMode: 1,
          saveProjects: null,
        }),
      ),
    ).toEqual({
      ...DEFAULT_SETTINGS,
      autoLevel: false,
      theme: "light",
    });
    expect(parseSettings(JSON.stringify({ language: "en" })).language).toBe("en");
    expect(
      parseSettings(JSON.stringify({ predictionMode: true, easyMode: true, saveProjects: true })),
    ).toEqual({ ...DEFAULT_SETTINGS, predictionMode: true, easyMode: true, saveProjects: true });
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

  it("writes only the three documented keys and clears only those", () => {
    const storage = createMemoryStorage({ "some-other-app": "keep me" });
    saveSettings(DEFAULT_SETTINGS, storage);
    saveLastCustom(DEFAULT_EFFECT_PARAMS, storage);
    saveMyPresets([{ name: "테스트", params: DEFAULT_EFFECT_PARAMS }], storage);
    expect(Array.from(storage.map.keys()).sort()).toEqual(
      [LAST_CUSTOM_KEY, MY_PRESETS_KEY, SETTINGS_KEY, "some-other-app"].sort(),
    );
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
    expect(encodeFx(DEFAULT_EFFECT_PARAMS).startsWith("2.")).toBe(true);
  });
});

describe("myPresets storage", () => {
  it("round-trips named recipes, sanitises names and caps at five items", () => {
    const storage = createMemoryStorage();
    expect(loadMyPresets(storage)).toEqual([]);
    const entries = Array.from({ length: 7 }, (_, index) => ({
      name: `설정 ${index + 1}`,
      params: { ...DEFAULT_EFFECT_PARAMS, rate: 1 + index / 100 },
    }));
    expect(saveMyPresets(entries, storage)).toBe(true);
    const loaded = loadMyPresets(storage);
    expect(loaded).toHaveLength(MAX_MY_PRESETS);
    expect(loaded[0]).toEqual(entries[0]);
    expect(loaded[4].name).toBe("설정 5");
    expect(Array.from(storage.map.keys())).toEqual([MY_PRESETS_KEY]);

    const sanitised = parseMyPresets(
      JSON.stringify([
        { name: "  이름\u0000정리  ", params: DEFAULT_EFFECT_PARAMS },
        { name: "", params: DEFAULT_EFFECT_PARAMS },
        { name: "잘못된 값", params: { ...DEFAULT_EFFECT_PARAMS, rate: 99 } },
        "not an object",
      ]),
    );
    expect(sanitised).toHaveLength(2);
    expect(sanitised[0].name).toBe("이름정리");
    expect(sanitised[1].name).toBe("내 설정 2");
  });

  it("rejects corrupt data and handles unavailable storage", () => {
    expect(parseMyPresets("{broken")).toEqual([]);
    expect(parseMyPresets(JSON.stringify({ not: "array" }))).toEqual([]);
    expect(parseMyPresets(null)).toEqual([]);
    expect(loadMyPresets(null)).toEqual([]);
    expect(saveMyPresets([], null)).toBe(false);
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
