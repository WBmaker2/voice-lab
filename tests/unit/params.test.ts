import { describe, expect, it } from "vitest";
import {
  DEFAULT_EFFECT_PARAMS,
  EFFECT_PARAM_KEYS,
  buildShareUrl,
  clampParams,
  decodeFx,
  describeCustomParams,
  describeParamChips,
  encodeFx,
  filtersToTone,
  isValidParamsStrict,
  paramsEqual,
  toneToFilters,
  upgradeStoredParams,
} from "../../src/domain/params";
import { CORE_PRESETS, EXTRA_PRESETS } from "../../src/domain/presets";
import type { EffectParams } from "../../src/domain/types";

describe("clampParams", () => {
  it("returns defaults for empty, null and unknown keys", () => {
    expect(clampParams({})).toEqual(DEFAULT_EFFECT_PARAMS);
    expect(clampParams(null)).toEqual(DEFAULT_EFFECT_PARAMS);
    expect(clampParams({ unknownKey: 123, rate: undefined } as unknown as Partial<EffectParams>)).toEqual(
      DEFAULT_EFFECT_PARAMS,
    );
    expect(clampParams({ nope: 9 } as unknown as Partial<EffectParams>)).toEqual(DEFAULT_EFFECT_PARAMS);
  });

  it("clamps every field to its documented range", () => {
    const low = clampParams({
      rate: 0.1,
      robotMix: -3,
      robotHz: 5,
      echoMix: -1,
      echoMs: 1,
      echoFeedback: -1,
      highpassHz: 1,
      lowpassHz: 10,
      drive: 0.2,
      volume: -1,
      reverbMix: -1,
      reverbSec: 0.01,
      chorusMix: -1,
      chorusCents: -5,
      bandpassLowHz: 1,
      bandpassHighHz: 100,
      bodyShift: -5,
      pitchShift: -50,
    });
    expect(low).toEqual({
      rate: 0.6,
      robotMix: 0,
      robotHz: 30,
      echoMix: 0,
      echoMs: 20,
      echoFeedback: 0,
      highpassHz: 80,
      lowpassHz: 500,
      drive: 1,
      volume: 0,
      reverbMix: 0,
      reverbSec: 0.2,
      chorusMix: 0,
      chorusCents: 0,
      bandpassLowHz: 80,
      bandpassHighHz: 500,
      bodyShift: -1,
      pitchShift: -5,
    });

    const high = clampParams({
      rate: 9,
      robotMix: 3,
      robotHz: 500,
      echoMix: 2,
      echoMs: 9999,
      echoFeedback: 4,
      highpassHz: 9999,
      lowpassHz: 99999,
      drive: 99,
      volume: 9,
      reverbMix: 5,
      reverbSec: 99,
      chorusMix: 4,
      chorusCents: 999,
      bandpassLowHz: 9000,
      bandpassHighHz: 99999,
      bodyShift: 9,
      pitchShift: 99,
    });
    expect(high).toEqual({
      rate: 1.8,
      robotMix: 1,
      robotHz: 80,
      echoMix: 1,
      echoMs: 600,
      echoFeedback: 0.7,
      highpassHz: 1200,
      lowpassHz: 12000,
      drive: 5,
      volume: 1,
      reverbMix: 1,
      reverbSec: 4,
      chorusMix: 1,
      chorusCents: 40,
      bandpassLowHz: 1200,
      bandpassHighHz: 12000,
      bodyShift: 1,
      pitchShift: 5,
    });
  });

  it("keeps boundary values and treats 0/negative as off for off-able fields", () => {
    const edges = clampParams({
      rate: 0.6,
      echoFeedback: 0.7,
      highpassHz: 0,
      lowpassHz: 0,
      drive: 0,
      reverbMix: 1,
      reverbSec: 0.2,
      chorusCents: 40,
      bandpassLowHz: 0,
      bandpassHighHz: 0,
    });
    expect(edges.rate).toBe(0.6);
    expect(edges.echoFeedback).toBe(0.7);
    expect(edges.highpassHz).toBe(0);
    expect(edges.lowpassHz).toBe(0);
    expect(edges.drive).toBe(0);
    expect(edges.volume).toBe(1);
    expect(edges.highpassHz).toBe(0);
    expect(clampParams({ highpassHz: -50 }).highpassHz).toBe(0);
    expect(clampParams({ drive: -2 }).drive).toBe(0);
    expect(clampParams({ volume: 1.5 }).volume).toBe(1);
    expect(clampParams({ rate: 1.8 }).rate).toBe(1.8);
  });

  it("falls back to defaults for NaN/infinity and non-numbers", () => {
    expect(clampParams({ rate: Number.NaN, volume: Number.POSITIVE_INFINITY }).rate).toBe(1);
    expect(clampParams({ volume: Number.POSITIVE_INFINITY }).volume).toBe(DEFAULT_EFFECT_PARAMS.volume);
    expect(clampParams({ echoMs: "200" as unknown as number }).echoMs).toBe(DEFAULT_EFFECT_PARAMS.echoMs);
  });
});

describe("shared effect code", () => {
  it("round-trips every preset and survives hash prefixes", () => {
    for (const preset of [...CORE_PRESETS, ...EXTRA_PRESETS]) {
      const code = encodeFx(preset.params);
      expect(code.startsWith("2.")).toBe(true);
      expect(decodeFx(code)).toEqual(preset.params);
      expect(decodeFx(`#fx=${code}`)).toEqual(preset.params);
      expect(decodeFx(`fx=${code}`)).toEqual(preset.params);
      expect(paramsEqual(decodeFx(code) as typeof preset.params, preset.params)).toBe(true);
    }
  });

  it("round-trips a custom parameter set", () => {
    const custom = clampParams({
      rate: 1.23,
      robotMix: 0.35,
      robotHz: 52,
      echoMix: 0.2,
      echoMs: 180,
      echoFeedback: 0.35,
      highpassHz: 320,
      lowpassHz: 4500,
      drive: 1.8,
      volume: 0.8,
      reverbMix: 0.25,
      reverbSec: 1.1,
      chorusMix: 0.3,
      chorusCents: 12,
      bandpassLowHz: 0,
      bandpassHighHz: 0,
      bodyShift: -0.35,
      pitchShift: 2.5,
    });
    expect(decodeFx(encodeFx(custom))).toEqual(custom);
  });

  it("rejects wrong versions, field counts, non-numbers and out-of-range values", () => {
    const code = encodeFx(DEFAULT_EFFECT_PARAMS);
    const parts = code.split(".");
    const withToken = (index: number, value: string): string => {
      const copy = [...parts];
      copy[index] = value;
      return copy.join(".");
    };
    expect(decodeFx(`3.${parts.slice(1).join(".")}`)).toBeNull();
    expect(decodeFx(parts.slice(0, -1).join("."))).toBeNull();
    expect(decodeFx(`${code}.0`)).toBeNull();
    expect(decodeFx("")).toBeNull();
    expect(decodeFx("#fx=")).toBeNull();
    expect(decodeFx(withToken(1, "abc"))).toBeNull();
    expect(decodeFx(withToken(1, ""))).toBeNull();
    expect(decodeFx(withToken(1, "200"))).toBeNull(); // rate 2.00 > 1.8
    expect(decodeFx(withToken(6, "80"))).toBeNull(); // feedback 0.8 > 0.7
    expect(decodeFx(withToken(7, "50"))).toBeNull(); // highpass 50 between 0 and 80
    expect(decodeFx(withToken(10, "-10"))).toBeNull(); // negative / non-digit token
    expect(decodeFx(withToken(10, "101"))).toBeNull(); // volume 1.01 > 1
    expect(decodeFx(withToken(9, "4"))).toBeNull(); // drive 0.4 between 0 and 1
    expect(decodeFx(withToken(3, "29"))).toBeNull(); // robotHz below 30
    expect(decodeFx(withToken(17, "-150"))).toBeNull(); // bodyShift below -1
    expect(decodeFx(withToken(18, "60"))).toBeNull(); // pitchShift above +5
    expect(decodeFx(withToken(17, "-35"))).toEqual({ ...DEFAULT_EFFECT_PARAMS, bodyShift: -0.35 });
    expect(decodeFx(withToken(18, "-50"))).toEqual({ ...DEFAULT_EFFECT_PARAMS, pitchShift: -5 });
    expect(decodeFx("not-a-code")).toBeNull();
    expect(decodeFx("1.170.0.45.0.200.0.180.0.0.100.0.150.0.16.0.0")).toEqual({
      ...DEFAULT_EFFECT_PARAMS,
      rate: 1.7,
      highpassHz: 180,
      echoFeedback: 0,
    });
  });

  it("builds share URLs without audio data", () => {
    const url = buildShareUrl(CORE_PRESETS[0].params, { origin: "https://example.test", pathname: "/voice-lab/" });
    expect(url.startsWith("https://example.test/voice-lab/#fx=2.")).toBe(true);
    expect(url).not.toContain("audio");
    expect(decodeFx(new URL(url).hash)).toEqual(CORE_PRESETS[0].params);
  });

  it("strict validation requires all fields and exact ranges", () => {
    expect(isValidParamsStrict(DEFAULT_EFFECT_PARAMS)).toBe(true);
    expect(isValidParamsStrict({ ...DEFAULT_EFFECT_PARAMS, rate: 1.81 })).toBe(false);
    const { volume: _volume, ...missing } = DEFAULT_EFFECT_PARAMS;
    void _volume;
    expect(isValidParamsStrict(missing)).toBe(false);
    expect(isValidParamsStrict(null)).toBe(false);
    expect(EFFECT_PARAM_KEYS).toHaveLength(18);
  });

  it("still decodes version-1 links and fills the new body/pitch fields with defaults", () => {
    const legacy = "1.170.0.45.0.200.0.180.0.0.100.0.150.0.16.0.0";
    const decoded = decodeFx(legacy);
    expect(decoded).not.toBeNull();
    expect(decoded!.rate).toBe(1.7);
    expect(decoded!.highpassHz).toBe(180);
    expect(decoded!.bodyShift).toBe(0);
    expect(decoded!.pitchShift).toBe(0);
    // A v1 link with the wrong number of fields is still rejected.
    expect(decodeFx("1.170.0.45")).toBeNull();
    // v2 field count must be exact too.
    const v2 = encodeFx(DEFAULT_EFFECT_PARAMS);
    expect(decodeFx(`${v2}.1`)).toBeNull();
    expect(decodeFx(v2.split(".").slice(0, -1).join("."))).toBeNull();
  });

  it("upgrades stored params that predate bodyShift/pitchShift", () => {
    const { bodyShift: _b, pitchShift: _p, ...legacy } = DEFAULT_EFFECT_PARAMS;
    void _b;
    void _p;
    expect(upgradeStoredParams(legacy)).toEqual(DEFAULT_EFFECT_PARAMS);
    expect(upgradeStoredParams({ ...legacy, rate: 2.5 })).toBeNull();
    expect(upgradeStoredParams({ ...DEFAULT_EFFECT_PARAMS, pitchShift: 9 })).toBeNull();
    expect(upgradeStoredParams(null)).toBeNull();
    expect(upgradeStoredParams({ ...legacy, bodyShift: -0.5, pitchShift: 3 })).toEqual({
      ...DEFAULT_EFFECT_PARAMS,
      bodyShift: -0.5,
      pitchShift: 3,
    });
  });
});

describe("tone mapping and descriptions", () => {
  it("maps tone 0 to no filters, positive to highpass and negative to lowpass", () => {
    expect(toneToFilters(0)).toEqual({ highpassHz: 0, lowpassHz: 0 });
    expect(toneToFilters(0.01)).toEqual({ highpassHz: 0, lowpassHz: 0 });
    const high = toneToFilters(1);
    expect(high.highpassHz).toBe(1200);
    expect(high.lowpassHz).toBe(0);
    const low = toneToFilters(-1);
    expect(low.lowpassHz).toBe(800);
    expect(low.highpassHz).toBe(0);
    expect(toneToFilters(0.5).highpassHz).toBeGreaterThan(200);
    expect(filtersToTone(high)).toBeCloseTo(1, 2);
    expect(filtersToTone(low)).toBeCloseTo(-1, 2);
    expect(filtersToTone({ highpassHz: 0, lowpassHz: 0 })).toBe(0);
  });

  it("describes custom params in three non-empty lines with actual values", () => {
    const lines = describeCustomParams(CORE_PRESETS[2].params);
    expect(lines).toHaveLength(3);
    expect(lines.join(" ")).toContain("45Hz");
    expect(lines.join(" ")).toContain("500~2,800Hz");
    expect(lines.join(" ")).not.toContain("NaN");
    expect(describeParamChips(CORE_PRESETS[2].params)).toContain("밴드패스 500~2,800Hz");
    expect(describeParamChips(CORE_PRESETS[3].params).some((chip) => chip.includes("280ms"))).toBe(true);
    const tuned = { ...DEFAULT_EFFECT_PARAMS, bodyShift: -0.5, pitchShift: 2 };
    const chipsKo = describeParamChips(tuned);
    expect(chipsKo.join(" | ")).toContain("바디 크게 50%");
    expect(chipsKo.join(" | ")).toContain("피치 +2.0반음");
    expect(describeParamChips(tuned, "en").join(" | ")).toContain("Body larger 50%");
    expect(describeParamChips(tuned, "en").join(" | ")).toContain("Pitch +2.0 st");
    expect(describeCustomParams(tuned).join(" ")).toContain("몸통 울림");
    expect(describeCustomParams(tuned, "en").join(" ")).toContain("Body resonance");
  });

  it("renders English chips and custom explanation lines when language is en", () => {
    const chips = describeParamChips(CORE_PRESETS[2].params, "en");
    expect(chips).toContain("Band-pass 500–2,800Hz");
    expect(chips.join(" | ")).toContain("Robot wobble 60% · 45Hz");
    const lines = describeCustomParams(
      {
        ...DEFAULT_EFFECT_PARAMS,
        rate: 0.8,
        robotMix: 0.3,
        highpassHz: 400,
        drive: 2.5,
        volume: 0.5,
      },
      "en",
    );
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain("×0.80");
    expect(lines[0]).toContain("1.25×");
    expect(lines[1]).toContain("Robot wobble 30%");
    expect(lines[2]).toContain("Sounds below 400Hz are reduced.");
    expect(lines[2]).toContain("400Hz");
    expect(lines[2]).toContain("drive 2.5");
    expect(lines[2]).toContain("50%");
  });

  it("mentions rate, reverb, chorus, drive and volume in chips when present", () => {
    const chips = describeParamChips({
      ...DEFAULT_EFFECT_PARAMS,
      rate: 1.5,
      drive: 2.5,
      reverbMix: 0.4,
      reverbSec: 2.8,
      chorusMix: 0.8,
      chorusCents: 16,
      volume: 0.5,
    });
    const joined = chips.join(" | ");
    expect(joined).toContain("속도/높이 ×1.50");
    expect(joined).toContain("drive 2.5");
    expect(joined).toContain("리버브 40% · 2.8초");
    expect(joined).toContain("합창 80% · ±16센트");
    expect(joined).toContain("음량 50%");
  });
});
