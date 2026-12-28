import { describe, expect, it } from "vitest";
import {
  CLASSROOM_STEPS,
  CLASSROOM_TOTAL_SEC,
  CLASSROOM_VARIABLES,
  stepForElapsed,
} from "../../src/domain/classroom";
import { MISSIONS, getMission, missionGoal, missionSteps, missionTitle } from "../../src/domain/missions";
import { isValidParamsStrict } from "../../src/domain/params";
import { CORE_PRESETS, EXTRA_PRESETS, PRESETS, presetDescription, presetExplanation, presetLabel } from "../../src/domain/presets";
import { QUIZ_QUESTIONS, quizExplanation, quizOptions, quizPrompt, quizTopic } from "../../src/domain/quiz";

describe("English preset content", () => {
  it("provides non-empty English labels, descriptions, three-line explanations and chips", () => {
    for (const preset of PRESETS) {
      expect(preset.labelEn.length).toBeGreaterThan(0);
      expect(preset.labelEn).not.toBe(preset.label);
      expect(preset.descriptionEn.length).toBeGreaterThan(5);
      expect(preset.explanationEn).toHaveLength(3);
      expect(preset.chipsEn.length).toBeGreaterThanOrEqual(2);
      for (const line of preset.explanationEn) {
        expect(line.length).toBeGreaterThan(15);
        expect(line).not.toContain("NaN");
        expect(line).not.toContain("undefined");
      }
      expect(presetLabel(preset, "en")).toBe(preset.labelEn);
      expect(presetLabel(preset, "ko")).toBe(preset.label);
      expect(presetDescription(preset, "en")).toBe(preset.descriptionEn);
      expect(presetExplanation(preset, "en")).toEqual(preset.explanationEn);
    }
    expect(CORE_PRESETS).toHaveLength(5);
    expect(EXTRA_PRESETS).toHaveLength(4);
  });
});

describe("inquiry missions", () => {
  it("defines four bilingual missions with valid lab starting recipes", () => {
    expect(MISSIONS).toHaveLength(4);
    expect(new Set(MISSIONS.map((mission) => mission.id)).size).toBe(4);
    for (const mission of MISSIONS) {
      expect(isValidParamsStrict(mission.labParams)).toBe(true);
      expect(missionTitle(mission, "en").length).toBeGreaterThan(5);
      expect(missionTitle(mission, "ko").length).toBeGreaterThan(3);
      expect(missionGoal(mission, "en")).not.toBe(missionGoal(mission, "ko"));
      expect(missionSteps(mission, "en")).toHaveLength(missionSteps(mission, "ko").length);
      expect(mission.questionEn.length).toBeGreaterThan(8);
    }
    expect(getMission("missing-id").id).toBe(MISSIONS[0].id);
    expect(getMission("phone-band").labLabelEn).toContain("Phone");
  });
});

describe("classroom mode content", () => {
  it("covers the 40 minutes continuously with six bilingual steps", () => {
    expect(CLASSROOM_STEPS).toHaveLength(6);
    expect(CLASSROOM_STEPS[0].startMin).toBe(0);
    expect(CLASSROOM_STEPS[CLASSROOM_STEPS.length - 1].endMin * 60).toBe(CLASSROOM_TOTAL_SEC);
    for (let i = 0; i < CLASSROOM_STEPS.length; i += 1) {
      const step = CLASSROOM_STEPS[i];
      expect(step.endMin).toBeGreaterThan(step.startMin);
      expect(step.titleEn.length).toBeGreaterThan(3);
      expect(step.summaryEn.length).toBeGreaterThan(20);
      expect(step.questionEn.length).toBeGreaterThan(10);
      if (i > 0) expect(step.startMin).toBe(CLASSROOM_STEPS[i - 1].endMin);
    }
    expect(CLASSROOM_VARIABLES).toHaveLength(5);
    expect(stepForElapsed(0).index).toBe(0);
    expect(stepForElapsed(5 * 60).index).toBe(1);
    expect(stepForElapsed(12 * 60 + 1).index).toBe(2);
    expect(stepForElapsed(2400).index).toBe(5);
    expect(stepForElapsed(99999).index).toBe(5);
  });
});

describe("English quiz content", () => {
  it("provides four options, an answer and an explanation in both languages", () => {
    expect(QUIZ_QUESTIONS).toHaveLength(4);
    for (const question of QUIZ_QUESTIONS) {
      expect(quizOptions(question, "ko")).toHaveLength(4);
      expect(quizOptions(question, "en")).toHaveLength(4);
      expect(question.answerIndex).toBeGreaterThanOrEqual(0);
      expect(question.answerIndex).toBeLessThan(4);
      expect(quizPrompt(question, "en").length).toBeGreaterThan(10);
      expect(quizTopic(question, "en").length).toBeGreaterThan(2);
      expect(quizExplanation(question, "en").length).toBeGreaterThan(20);
    }
  });
});
