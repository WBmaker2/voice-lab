import type { EffectParams, Language } from "./types";

export type SentencePart = { id: string; ko: string; en: string };

export const SENTENCE_WHAT_OPTIONS: SentencePart[] = [
  { id: "rate", ko: "속도와 높이", en: "speed and pitch" },
  { id: "robot", ko: "로봇 변조", en: "robot wobble" },
  { id: "echo", ko: "에코", en: "echo" },
  { id: "filter", ko: "톤(필터)", en: "tone (filter)" },
  { id: "chorus", ko: "합창", en: "chorus" },
  { id: "reverb", ko: "리버브", en: "reverb" },
  { id: "body", ko: "몸통 울림(바디)", en: "body resonance" },
  { id: "pitch", ko: "피치", en: "pitch" },
  { id: "volume", ko: "음량", en: "volume" },
];

export const SENTENCE_HOW_OPTIONS: SentencePart[] = [
  { id: "faster", ko: "빠르게", en: "faster" },
  { id: "slower", ko: "느리게", en: "slower" },
  { id: "stronger", ko: "세게", en: "stronger" },
  { id: "weaker", ko: "약하게", en: "more gently" },
  { id: "longer", ko: "길게", en: "longer" },
  { id: "shorter", ko: "짧게", en: "shorter" },
  { id: "higher", ko: "높게", en: "higher" },
  { id: "lower", ko: "낮게", en: "lower" },
  { id: "bigger", ko: "크게", en: "bigger" },
  { id: "smaller", ko: "작게", en: "smaller" },
  { id: "brighter", ko: "밝게", en: "brighter" },
  { id: "darker", ko: "어둡게", en: "darker" },
];

export const SENTENCE_RESULT_OPTIONS: SentencePart[] = [
  { id: "higherShorter", ko: "높고 짧아졌다", en: "higher and shorter" },
  { id: "lowerLonger", ko: "낮고 길어졌다", en: "lower and longer" },
  { id: "wobbled", ko: "규칙적으로 떨렸다", en: "wobbled regularly" },
  { id: "echoTail", ko: "울림 꼬리가 길어졌다", en: "grew a longer echo tail" },
  { id: "brighter", ko: "맑고 가벼워졌다", en: "became brighter and lighter" },
  { id: "darker", ko: "어둡고 묵직해졌다", en: "became darker and heavier" },
  { id: "richer", ko: "풍성해졌다", en: "became richer and fuller" },
  { id: "bigger", ko: "크고 묵직해졌다", en: "became bigger and deeper" },
  { id: "smaller", ko: "작고 가벼워졌다", en: "became smaller and lighter" },
  { id: "quieter", ko: "작아졌다", en: "became quieter" },
];

export type SentenceParts = { what: string; how: string; result: string };

export function sentencePartLabel(options: SentencePart[], id: string, language: Language = "ko"): string {
  const found = options.find((option) => option.id === id);
  if (!found) return options[0] ? (language === "en" ? options[0].en : options[0].ko) : "";
  return language === "en" ? found.en : found.ko;
}

/** Suggest sensible sentence chips from the current effect parameters. */
export function suggestSentenceParts(params: Partial<EffectParams> | null | undefined): SentenceParts {
  const p = params ?? {};
  const rate = typeof p.rate === "number" ? p.rate : 1;
  if (rate > 1.03) return { what: "rate", how: "faster", result: "higherShorter" };
  if (rate < 0.97) return { what: "rate", how: "slower", result: "lowerLonger" };
  if ((p.robotMix ?? 0) > 0.05) return { what: "robot", how: "stronger", result: "wobbled" };
  if ((p.echoMix ?? 0) > 0.05) {
    return { what: "echo", how: (p.echoMs ?? 200) >= 250 ? "longer" : "stronger", result: "echoTail" };
  }
  if ((p.reverbMix ?? 0) > 0.05) return { what: "reverb", how: "longer", result: "richer" };
  if ((p.chorusMix ?? 0) > 0.05) return { what: "chorus", how: "stronger", result: "richer" };
  if ((p.bodyShift ?? 0) < -0.04) return { what: "body", how: "bigger", result: "bigger" };
  if ((p.bodyShift ?? 0) > 0.04) return { what: "body", how: "smaller", result: "smaller" };
  if ((p.pitchShift ?? 0) > 0.05) return { what: "pitch", how: "higher", result: "brighter" };
  if ((p.pitchShift ?? 0) < -0.05) return { what: "pitch", how: "lower", result: "darker" };
  if ((p.highpassHz ?? 0) > 0) return { what: "filter", how: "brighter", result: "brighter" };
  if ((p.lowpassHz ?? 0) > 0) return { what: "filter", how: "darker", result: "darker" };
  if ((p.volume ?? 1) < 0.95) return { what: "volume", how: "smaller", result: "quieter" };
  return { what: "rate", how: "stronger", result: "richer" };
}

export function composeSentence(parts: SentenceParts, language: Language = "ko"): string {
  const what = sentencePartLabel(SENTENCE_WHAT_OPTIONS, parts.what, language);
  const how = sentencePartLabel(SENTENCE_HOW_OPTIONS, parts.how, language);
  const result = sentencePartLabel(SENTENCE_RESULT_OPTIONS, parts.result, language);
  if (language === "en") return `I changed ${what} to be ${how}, and the sound ${result}.`;
  return `나는 ${what}을(를) ${how} 바꿨더니, ${result}.`;
}

export const SELF_ASSESSMENT_CHECKS: Array<{ ko: string; en: string }> = [
  { ko: "무엇을 바꿨는지 분명히 적었나요?", en: "Did I say clearly what I changed?" },
  { ko: "파형이나 숫자 같은 근거를 들었나요?", en: "Did I give evidence from the waveform or numbers?" },
  { ko: "왜 그렇게 변했는지 설명했나요?", en: "Did I explain why it changed?" },
];

export const SELF_ASSESSMENT_LEVELS: Array<{ id: "strong" | "developing" | "support"; ko: string; en: string }> = [
  { id: "strong", ko: "잘함", en: "Strong" },
  { id: "developing", ko: "보통", en: "Developing" },
  { id: "support", ko: "도움 필요", en: "Needs support" },
];

export function summarizeSelfAssessment(
  level: string,
  checks: boolean[],
  language: Language = "ko",
): string {
  const found = SELF_ASSESSMENT_LEVELS.find((item) => item.id === level);
  if (!found) return "";
  const count = checks.filter(Boolean).length;
  const label = language === "en" ? found.en : found.ko;
  return language === "en"
    ? `Self-assessment: ${label} (${count}/3 checks)`
    : `스스로 평가: ${label} (점검 ${count}/3)`;
}
