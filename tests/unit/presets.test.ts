import { describe, expect, it } from "vitest";
import { isValidParamsStrict } from "../../src/domain/params";
import { CORE_PRESETS, EXTRA_PRESETS, PRESETS, PRESET_MAP, getPreset, isPresetId } from "../../src/domain/presets";

describe("preset constants", () => {
  it("has the five core presets in display order and four extra presets", () => {
    expect(CORE_PRESETS.map((p) => p.id)).toEqual(["chipmunk", "giant", "robot", "cave", "phone"]);
    expect(EXTRA_PRESETS.map((p) => p.id)).toEqual(["space", "bathroom", "chorus", "whisper"]);
    expect(PRESETS).toHaveLength(9);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(9);
    expect(isPresetId("robot")).toBe(true);
    expect(isPresetId("nope")).toBe(false);
    expect(getPreset("phone").label).toBe("전화기");
    expect(Object.keys(PRESET_MAP)).toHaveLength(9);
  });

  it("matches the design table for every core preset", () => {
    const table = {
      chipmunk: { rate: 1.7, robotMix: 0, robotHz: 45, echoMix: 0, echoMs: 200, echoFeedback: 0, highpassHz: 180, lowpassHz: 0, drive: 0 },
      giant: { rate: 0.65, robotMix: 0, robotHz: 45, echoMix: 0.12, echoMs: 40, echoFeedback: 0.15, highpassHz: 0, lowpassHz: 1200, drive: 0 },
      robot: { rate: 1, robotMix: 0.6, robotHz: 45, echoMix: 0.2, echoMs: 25, echoFeedback: 0.1, highpassHz: 0, lowpassHz: 0, drive: 0 },
      cave: { rate: 1, robotMix: 0, robotHz: 45, echoMix: 0.4, echoMs: 280, echoFeedback: 0.45, highpassHz: 0, lowpassHz: 900, drive: 0 },
      phone: { rate: 1, robotMix: 0, robotHz: 45, echoMix: 0, echoMs: 200, echoFeedback: 0, highpassHz: 400, lowpassHz: 3200, drive: 2.5 },
    } as const;
    for (const [id, expected] of Object.entries(table)) {
      expect(getPreset(id as keyof typeof table).params).toMatchObject(expected);
    }
    // Robot's band-pass lives in the dedicated extension fields, so the base
    // highpass/lowpass values from the table stay 0.
    expect(getPreset("robot").params.bandpassLowHz).toBe(500);
    expect(getPreset("robot").params.bandpassHighHz).toBe(2800);
  });

  it("gives every preset valid params, three explanation lines and chips", () => {
    for (const preset of PRESETS) {
      expect(isValidParamsStrict(preset.params)).toBe(true);
      expect(preset.label.length).toBeGreaterThan(0);
      expect(preset.description.length).toBeGreaterThan(5);
      expect(preset.chips.length).toBeGreaterThanOrEqual(2);
      expect(preset.explanation).toHaveLength(3);
      for (const line of preset.explanation) {
        expect(line.length).toBeGreaterThan(10);
        expect(line).not.toContain("NaN");
        expect(line).not.toContain("undefined");
      }
      expect(preset.accentVar).toBe(`--fx-${preset.id}`);
      expect(preset.tier).toBe(["chipmunk", "giant", "robot", "cave", "phone"].includes(preset.id) ? "core" : "extra");
    }
  });

  it("builds explanations from the same constants (no mismatched numbers)", () => {
    expect(getPreset("chipmunk").explanation[0]).toContain("1.70배");
    expect(getPreset("chipmunk").explanation[1]).toContain("0.59배");
    expect(getPreset("giant").explanation[1]).toContain("1.54배");
    expect(getPreset("robot").explanation[0]).toContain("45Hz");
    expect(getPreset("robot").explanation[1]).toContain("500~2,800Hz");
    expect(getPreset("cave").explanation[0]).toContain("280ms");
    expect(getPreset("cave").explanation[1]).toContain("45%");
    expect(getPreset("phone").explanation[0]).toContain("400Hz");
    expect(getPreset("phone").explanation[0]).toContain("3,200Hz");
    expect(getPreset("phone").explanation[2]).toContain("drive 2.5");
    expect(getPreset("space").explanation[0]).toContain("2.8초");
    expect(getPreset("chorus").explanation[0]).toContain("±16센트");
    expect(getPreset("whisper").explanation[2]).toContain("82%");
  });

  it("keeps extra preset values inside their intended ranges", () => {
    for (const id of ["space", "bathroom", "chorus", "whisper"] as const) {
      const p = getPreset(id).params;
      expect(p.rate).toBeGreaterThanOrEqual(0.6);
      expect(p.rate).toBeLessThanOrEqual(1.8);
      expect(p.echoFeedback).toBeLessThanOrEqual(0.7);
    }
    expect(getPreset("space").params.reverbMix).toBeGreaterThan(0.3);
    expect(getPreset("chorus").params.chorusMix).toBeGreaterThan(0.5);
    expect(getPreset("whisper").params.highpassHz).toBeGreaterThan(500);
  });
});
