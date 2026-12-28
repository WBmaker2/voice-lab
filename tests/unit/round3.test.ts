import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { cropMonoSegment, LONG_FILE_SAMPLE_RATE, MAX_LONG_FILE_DURATION_SEC } from "../../src/audio/decode";
import { buildClassFlow, CLASS_DURATIONS, durationLabel } from "../../src/domain/class-card";
import {
  CLASSROOM_ROLES,
  ROTATION_STEPS,
  STATION_CARDS,
  stepForElapsed,
  stepsForMode,
} from "../../src/domain/classroom";
import {
  buildCustomMission,
  decodeCustomMission,
  encodeCustomMission,
  missionShareHash,
  readMissionCodeFromHash,
} from "../../src/domain/custom-mission";
import { DEFAULT_EFFECT_PARAMS, isValidParamsStrict } from "../../src/domain/params";
import {
  actualLengthDirection,
  actualPitchDirection,
  evaluatePrediction,
  predictionLengthLabel,
  predictionPitchLabel,
  summarizePrediction,
} from "../../src/domain/prediction";
import { RECIPES, isValidRecipeId, recipeDescription, recipeName } from "../../src/domain/recipes";
import {
  composeSentence,
  sentencePartLabel,
  SENTENCE_WHAT_OPTIONS,
  suggestSentenceParts,
  summarizeSelfAssessment,
} from "../../src/domain/sentence";
import { describeSpectrumComparison } from "../../src/domain/spectrogram";
import {
  ambienceLabel,
  buildStorySrt,
  formatSrtTime,
  generateAmbience,
  mixAmbienceIntoBuffer,
  planStoryTimings,
  STORY_AMBIENCES,
  STORY_MAX_SEC,
} from "../../src/domain/story";
import { buildProjectRecord, sanitizeProjectName } from "../../src/storage/projects";
import { makeQrMatrix } from "../../src/ui/qr-code";
import { FakeAudioBuffer } from "./helpers";

describe("prediction (POE)", () => {
  it("derives actual pitch and length direction from params and durations", () => {
    expect(actualPitchDirection({ rate: 1.7 })).toBe("higher");
    expect(actualPitchDirection({ rate: 0.65 })).toBe("lower");
    expect(actualPitchDirection({ rate: 1.02 })).toBe("same");
    expect(actualPitchDirection({ rate: 1, pitchShift: 2 })).toBe("higher");
    expect(actualPitchDirection({ rate: 0.8, pitchShift: 4 })).toBe("same"); // 0.8 * 1.26 ≈ 1.008
    expect(actualLengthDirection(2.5, 1.5)).toBe("shorter");
    expect(actualLengthDirection(2.5, 3.8)).toBe("longer");
    expect(actualLengthDirection(2.5, 2.52)).toBe("same");
  });

  it("evaluates guesses and summarises them in both languages", () => {
    const record = evaluatePrediction({
      params: { rate: 1.7 },
      originalDurationSec: 2.5,
      resultDurationSec: 1.5,
      guess: { pitch: "higher", length: "same" },
      label: "다람쥐",
      labelEn: "Chipmunk",
    });
    expect(record.actual).toEqual({ pitch: "higher", length: "shorter" });
    expect(record.pitchCorrect).toBe(true);
    expect(record.lengthCorrect).toBe(false);
    expect(record.rate).toBe(1.7);
    const ko = summarizePrediction(record, "ko");
    expect(ko).toContain("다람쥐");
    expect(ko).toContain("높이는 ‘높아짐’ → 실제 ‘높아짐’(맞음)");
    expect(ko).toContain("길이는 ‘그대로’ → 실제 ‘짧아짐’(달랐음)");
    const en = summarizePrediction(record, "en");
    expect(en).toContain("Chipmunk");
    expect(en).toContain("pitch higher → actually higher (matched)");
    expect(en).toContain("length about the same → actually shorter (different)");
    expect(predictionPitchLabel("lower", "en")).toBe("Lower");
    expect(predictionLengthLabel("longer", "en")).toBe("Longer");
  });
});

describe("sentence builder and self-assessment", () => {
  it("suggests chips from the current params", () => {
    expect(suggestSentenceParts({ rate: 1.7 })).toEqual({ what: "rate", how: "faster", result: "higherShorter" });
    expect(suggestSentenceParts({ rate: 0.65 })).toEqual({ what: "rate", how: "slower", result: "lowerLonger" });
    expect(suggestSentenceParts({ rate: 1, robotMix: 0.6 }).result).toBe("wobbled");
    expect(suggestSentenceParts({ rate: 1, echoMix: 0.3, echoMs: 300 }).how).toBe("longer");
    expect(suggestSentenceParts({ rate: 1, bodyShift: -0.4 }).result).toBe("bigger");
    expect(suggestSentenceParts({ rate: 1, pitchShift: 2 }).what).toBe("pitch");
    expect(suggestSentenceParts(null).what).toBe("rate");
  });

  it("composes bilingual sentences and self-assessment summaries", () => {
    const parts = { what: "rate", how: "faster", result: "higherShorter" };
    expect(composeSentence(parts, "ko")).toBe("나는 속도와 높이을(를) 빠르게 바꿨더니, 높고 짧아졌다.");
    expect(composeSentence(parts, "en")).toBe("I changed speed and pitch to be faster, and the sound higher and shorter.");
    expect(sentencePartLabel(SENTENCE_WHAT_OPTIONS, "missing", "ko")).toBe("속도와 높이");
    expect(summarizeSelfAssessment("strong", [true, true, false], "ko")).toBe("스스로 평가: 잘함 (점검 2/3)");
    expect(summarizeSelfAssessment("developing", [true, false, false], "en")).toBe("Self-assessment: Developing (1/3 checks)");
    expect(summarizeSelfAssessment("", [true, true, true], "ko")).toBe("");
  });
});

describe("custom missions", () => {
  it("round-trips a mission definition through a URL-safe code", () => {
    const input = {
      title: "우리 반 로봇 탐험",
      goal: "로봇 주파수를 바꾸며 떨림이 어떻게 달라지는지 관찰해요.",
      question: "로봇 주파수를 두 배로 하면 1초에 몇 번 떨릴까요?",
      presetId: "robot" as const,
    };
    const code = encodeCustomMission(input);
    expect(code).not.toBeNull();
    expect(code!.startsWith("m1.")).toBe(true);
    expect(decodeCustomMission(code)).toEqual(input);
    const hash = missionShareHash(code!);
    expect(hash.startsWith("#/missions?m=m1.")).toBe(true);
    expect(readMissionCodeFromHash(hash)).toBe(code);
    expect(readMissionCodeFromHash("#/missions")).toBeNull();
    const mission = buildCustomMission(input);
    expect(mission.id).toBe("custom");
    expect(mission.title).toBe(input.title);
    expect(mission.titleEn).toBe(input.title);
    expect(mission.questionEn).toBe(input.question);
    expect(mission.stepsEn).toHaveLength(4);
    expect(isValidParamsStrict(mission.labParams)).toBe(true);
    expect(mission.labParams.robotMix).toBeGreaterThan(0);
  });

  it("rejects invalid input, empty fields and corrupt codes", () => {
    expect(encodeCustomMission({ title: " ", goal: "g", question: "q", presetId: "robot" })).toBeNull();
    expect(encodeCustomMission({ title: "t", goal: "g", question: "q", presetId: "nope" as never })).toBeNull();
    expect(decodeCustomMission("m1.not-base64!!")).toBeNull();
    expect(decodeCustomMission("m2.abc")).toBeNull();
    expect(decodeCustomMission(null)).toBeNull();
    const code = encodeCustomMission({ title: "t", goal: "g", question: "q", presetId: "cave" })!;
    const tampered = `${code.slice(0, -3)}AAA`;
    expect(decodeCustomMission(tampered)).toBeNull();
  });
});

describe("recipe library", () => {
  it("defines eight unique bilingual recipes with strictly valid parameters", () => {
    expect(RECIPES).toHaveLength(8);
    expect(new Set(RECIPES.map((recipe) => recipe.id)).size).toBe(8);
    for (const recipe of RECIPES) {
      expect(isValidParamsStrict(recipe.params)).toBe(true);
      expect(recipe.nameEn.length).toBeGreaterThan(2);
      expect(recipe.nameEn).not.toBe(recipe.name);
      expect(recipe.descriptionEn).not.toBe(recipe.description);
      expect(recipeName(recipe, "en")).toBe(recipe.nameEn);
      expect(recipeDescription(recipe, "ko")).toBe(recipe.description);
      expect(isValidRecipeId(recipe.id)).toBe(true);
    }
    expect(isValidRecipeId("missing")).toBe(false);
    expect(RECIPES.some((recipe) => recipe.params.pitchShift !== 0)).toBe(true);
    expect(RECIPES.some((recipe) => recipe.params.bodyShift !== 0)).toBe(true);
  });
});

describe("story board helpers", () => {
  it("lays out timings with gaps and caps at 30 seconds", () => {
    const plan = planStoryTimings([2, 3, 4], 500);
    expect(plan.timings.map((t) => [t.startSec, t.endSec])).toEqual([
      [0, 2],
      [2.5, 5.5],
      [6, 10],
    ]);
    expect(plan.rawTotalSec).toBe(10);
    expect(plan.trimmed).toBe(false);
    const long = planStoryTimings([12, 12, 12], 500);
    expect(long.timings[1].endSec).toBeLessThanOrEqual(STORY_MAX_SEC);
    expect(long.timings[2].startSec).toBeLessThanOrEqual(STORY_MAX_SEC);
    expect(long.trimmed).toBe(true);
    expect(long.rawTotalSec).toBeGreaterThan(STORY_MAX_SEC);
  });

  it("formats SRT subtitles and skips empty ones", () => {
    expect(formatSrtTime(0)).toBe("00:00:00,000");
    expect(formatSrtTime(65.432)).toBe("00:01:05,432");
    expect(formatSrtTime(3723.5)).toBe("01:02:03,500");
    expect(buildStorySrt([])).toBe("");
    const timings = [
      { index: 0, startSec: 0, endSec: 1.5, subtitle: "안녕!" },
      { index: 1, startSec: 2, endSec: 4, subtitle: "   " },
      { index: 2, startSec: 4.5, endSec: 6.2, subtitle: "반가워요" },
    ];
    const srt = buildStorySrt(timings, "테스트 장면");
    expect(srt).toContain("1\n00:00:00,000 --> 00:00:01,500\n안녕!");
    expect(srt).toContain("2\n00:00:04,500 --> 00:00:06,200\n반가워요");
    expect(srt).not.toContain("NOTE");
    expect(srt.trim().split("\n\n")).toHaveLength(2);
  });

  it("synthesizes deterministic bounded ambience for rain, wind and fire", () => {
    expect(ambienceLabel("rain", "en")).toBe("Rain");
    expect(STORY_AMBIENCES).toHaveLength(4);
    const silence = generateAmbience("none", 0.2, 8000);
    expect(silence.length).toBe(1600);
    expect(silence.every((v) => v === 0)).toBe(true);
    for (const kind of ["rain", "wind", "fire"] as const) {
      const a = generateAmbience(kind, 0.5, 8000, 123);
      const b = generateAmbience(kind, 0.5, 8000, 123);
      expect(a.length).toBe(4000);
      expect(Array.from(a.slice(0, 50))).toEqual(Array.from(b.slice(0, 50)));
      let peak = 0;
      let energy = 0;
      for (const value of a) {
        expect(Number.isFinite(value)).toBe(true);
        peak = Math.max(peak, Math.abs(value));
        energy += value * value;
      }
      expect(peak).toBeGreaterThan(0.05);
      expect(peak).toBeLessThanOrEqual(1);
      expect(energy).toBeGreaterThan(1);
    }
  });
});

describe("class card variants and classroom rotation", () => {
  it("builds 20, 40 and 80 minute flows in both languages", () => {
    expect(CLASS_DURATIONS).toEqual([20, 40, 80]);
    expect(durationLabel(20, "ko")).toBe("20분");
    expect(durationLabel(80, "en")).toBe("80 min");
    const expected: Record<number, number> = { 20: 5, 40: 6, 80: 8 };
    for (const duration of CLASS_DURATIONS) {
      for (const language of ["ko", "en"] as const) {
        const flow = buildClassFlow(duration, language);
        expect(flow).toHaveLength(expected[duration]);
        expect(flow[flow.length - 1].time).toContain(String(duration));
        for (const step of flow) {
          expect(step.title.length).toBeGreaterThan(3);
          expect(step.text.length).toBeGreaterThan(20);
        }
      }
    }
  });

  it("covers 40 minutes with rotation steps, roles and station cards", () => {
    expect(ROTATION_STEPS).toHaveLength(6);
    expect(ROTATION_STEPS[0].startMin).toBe(0);
    expect(ROTATION_STEPS[ROTATION_STEPS.length - 1].endMin).toBe(40);
    expect(ROTATION_STEPS.filter((s) => s.id.startsWith("station-"))).toHaveLength(4);
    expect(CLASSROOM_ROLES).toHaveLength(4);
    expect(STATION_CARDS).toHaveLength(4);
    expect(CLASSROOM_ROLES.map((role) => role.ko)).toEqual(["조작", "기록", "발표", "시간"]);
    expect(STATION_CARDS.map((card) => card.ko)).toEqual(["속도와 높이", "필터(톤)", "로봇 변조", "에코"]);
    expect(stepsForMode("rotation")).toBe(ROTATION_STEPS);
    expect(stepForElapsed(4 * 60, ROTATION_STEPS).step.id).toBe("station-rate");
    expect(stepForElapsed(12 * 60, ROTATION_STEPS).step.id).toBe("station-filter");
    expect(stepForElapsed(28 * 60 + 30, ROTATION_STEPS).step.id).toBe("station-echo");
  });
});

describe("spectrogram pitch summary", () => {
  it("mentions rising, falling and similar pitch in both languages", () => {
    const bands = { lowDb: 0, midDb: 0, highDb: 0 };
    const upKo = describeSpectrumComparison(DEFAULT_EFFECT_PARAMS, bands, "ko", { originalHz: 210, resultHz: 357 });
    expect(upKo).toContain("평균 높이는 210Hz에서 357Hz로 약 1.70배 높아졌어요");
    const downEn = describeSpectrumComparison(DEFAULT_EFFECT_PARAMS, bands, "en", { originalHz: 300, resultHz: 200 });
    expect(downEn).toContain("Average pitch falls from 300Hz to 200Hz");
    const sameKo = describeSpectrumComparison(DEFAULT_EFFECT_PARAMS, bands, "ko", { originalHz: 220, resultHz: 223 });
    expect(sameKo).toContain("비슷해요");
    expect(describeSpectrumComparison(DEFAULT_EFFECT_PARAMS, bands, "ko", { originalHz: 0, resultHz: 220 })).not.toContain("평균 높이");
  });
});

describe("long file cropping", () => {
  it("crops a mono segment across channels with bounds", () => {
    const left = new Float32Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const right = new Float32Array([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    const cropped = cropMonoSegment([left, right], 10, 0.2, 0.5);
    expect(Array.from(cropped)).toEqual([7, 8, 9, 10, 11]);
    // Start beyond the end clamps to the final sample rather than throwing.
    const clamped = cropMonoSegment([left], 10, 5, 2);
    expect(Array.from(clamped)).toEqual([9]);
    expect(cropMonoSegment([], 10, 0, 2).length).toBe(0);
    expect(LONG_FILE_SAMPLE_RATE).toBe(16000);
    expect(MAX_LONG_FILE_DURATION_SEC).toBe(900);
  });
});

describe("project record helpers", () => {
  it("sanitises names and copies PCM channels", () => {
    expect(sanitizeProjectName("  내\u0000 프로젝트  ")).toBe("내 프로젝트");
    expect(sanitizeProjectName("   ")).toBe("프로젝트");
    expect(sanitizeProjectName("x".repeat(60)).length).toBe(40);
    const pcm = [new Float32Array([0.1, 0.2])];
    const record = buildProjectRecord({
      name: "테스트",
      pcm,
      sampleRate: 44100,
      durationSec: 2,
      originalSource: "mic",
      presetId: "robot",
      resultParams: DEFAULT_EFFECT_PARAMS,
    });
    expect(record.id.startsWith("project-")).toBe(true);
    expect(record.channels).toBe(1);
    expect(record.pcm[0]).not.toBe(pcm[0]);
    expect(record.pcm[0][0]).toBeCloseTo(0.1, 5);
    expect(record.pcm[0][1]).toBeCloseTo(0.2, 5);
    pcm[0][0] = 0.9;
    expect(record.pcm[0][0]).toBeCloseTo(0.1, 5);
    expect(record.resultParams).not.toBe(DEFAULT_EFFECT_PARAMS);
  });
});

describe("QR code encoder", () => {
  it("encodes a mission URL into a matrix that decodes back", () => {
    const url = "https://wbmaker2.github.io/voice-lab/#/missions?m=m1.eyJ0ZXN0IjoiVm9pY2UgTGFiIn0";
    const matrix = makeQrMatrix(url);
    expect(matrix).not.toBeNull();
    const size = matrix!.size;
    expect(size).toBeGreaterThanOrEqual(21);
    const scale = 5;
    const margin = 4;
    const dim = (size + margin * 2) * scale;
    const rgba = new Uint8ClampedArray(dim * dim * 4).fill(255);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (!matrix!.modules[row * size + col]) continue;
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const px = (col + margin) * scale + dx;
            const py = (row + margin) * scale + dy;
            const offset = (py * dim + px) * 4;
            rgba[offset] = 0;
            rgba[offset + 1] = 0;
            rgba[offset + 2] = 0;
          }
        }
      }
    }
    const decoded = jsQR(rgba, dim, dim);
    expect(decoded).not.toBeNull();
    expect(decoded!.data).toBe(url);
    expect(makeQrMatrix("")).toBeNull();
  });
});

describe("story ambience mixing", () => {
  it("mixes synthesized ambience under an existing buffer without clipping", () => {
    const buffer = new FakeAudioBuffer({ length: 4410, numberOfChannels: 1, sampleRate: 44100, channels: [new Float32Array(4410)] });
    mixAmbienceIntoBuffer(buffer as unknown as AudioBuffer, "rain", 0.11, 44100);
    const data = buffer.getChannelData(0);
    let energy = 0;
    for (const value of data) energy += value * value;
    expect(energy).toBeGreaterThan(1e-6);
    let peak = 0;
    for (const value of data) peak = Math.max(peak, Math.abs(value));
    expect(peak).toBeLessThanOrEqual(0.9);
  });
});
