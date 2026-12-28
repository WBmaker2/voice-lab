import type { Language } from "./types";

export type ClassroomStep = {
  id: string;
  startMin: number;
  endMin: number;
  title: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  question: string;
  questionEn: string;
};

export const CLASSROOM_TOTAL_MIN = 40;
export const CLASSROOM_TOTAL_SEC = CLASSROOM_TOTAL_MIN * 60;

export const CLASSROOM_STEPS: ClassroomStep[] = [
  {
    id: "warmup",
    startMin: 0,
    endMin: 5,
    title: "들어가기 · 소리에도 모양이 있어요",
    titleEn: "Warm-up · Sound has a shape",
    summary:
      "짧은 문장을 말하게 하고, 소리 없이 파형만 보고 무엇이 다른지 짝과 이야기해요. “오늘은 이 파형을 내 손으로 바꿔 봅니다.”",
    summaryEn:
      "Say a short sentence, then look only at the waveform and discuss with a partner what might differ. “Today we will reshape this waveform ourselves.”",
    question: "같은 문장을 다르게 들리게 하려면 무엇을 바꿀 수 있을까요?",
    questionEn: "What could we change to make the same sentence sound different?",
  },
  {
    id: "record",
    startMin: 5,
    endMin: 12,
    title: "녹음 · 내 목소리 준비",
    titleEn: "Record · prepare your voice",
    summary:
      "3~5초 문장을 녹음해요. 녹음 시작을 누를 때만 마이크 권한을 묻고, 최대 10초에서 자동으로 멈춰요. 마이크가 없으면 오디오 파일 불러오기로 대신해요.",
    summaryEn:
      "Record a 3–5 second sentence. The microphone permission appears only when you press Record, and it auto-stops at 10 seconds. No microphone? Load an audio file instead.",
    question: "내 목소리 파형에서 가장 높은 부분은 어디인가요?",
    questionEn: "Where is the tallest part of your voice waveform?",
  },
  {
    id: "presets",
    startMin: 12,
    endMin: 22,
    title: "프리셋 비교 · 다람쥐 vs 거인",
    titleEn: "Compare presets · Chipmunk vs Giant",
    summary:
      "다람쥐(×1.70)와 거인(×0.65)을 차례로 적용하고 원본과 번갈아 들어요. 파형의 길이와 높이, 들리는 느낌을 관찰 노트에 적어요.",
    summaryEn:
      "Apply Chipmunk (×1.70) and Giant (×0.65) in turn and A/B listen with the original. Note waveform length, height and how each sounds.",
    question: "빠르게 하면 높이만 바뀔까요, 길이도 함께 바뀔까요?",
    questionEn: "When played faster, does only pitch change, or length as well?",
  },
  {
    id: "lab",
    startMin: 22,
    endMin: 32,
    title: "실험실 탐구 · 한 번에 하나만 바꾸기",
    titleEn: "Lab inquiry · change one variable at a time",
    summary:
      "모둠별로 변인을 하나씩 맡아 실험실에서 바꿔요. 바꾼 값과 파형의 변화를 기록하고, 공유 링크로 같은 설정을 친구에게 전해요.",
    summaryEn:
      "Each group takes one variable and changes it in the Lab. Record the value and waveform change, then hand the recipe to a friend with a share link.",
    question: "변인 하나를 바꿨을 때 파형에서 무엇이 달라졌나요?",
    questionEn: "What changed in the waveform when you changed one variable?",
  },
  {
    id: "explain",
    startMin: 32,
    endMin: 38,
    title: "원리 정리 · 퀴즈와 설명 만들기",
    titleEn: "Explain · quiz and one-sentence science",
    summary:
      "소리 원리 퀴즈 4문항을 풀고, 모둠별로 한 효과를 골라 “우리는 ○○을 ○○만큼 바꿨더니 파형이 ○○해졌다” 문장으로 설명해요.",
    summaryEn:
      "Solve the four Sound Quiz questions, then each group explains one effect: “We changed ___ by ___ and the waveform became ___.”",
    question: "우리 모둠이 바꾼 효과를 한 문장으로 설명하면?",
    questionEn: "How would you explain your group's effect in one sentence?",
  },
  {
    id: "wrapup",
    startMin: 38,
    endMin: 40,
    title: "저장과 정리 · 허락과 안전",
    titleEn: "Save & wrap up · consent and safety",
    summary:
      "원하는 사람만 WAV로 내려받아요. 클립은 메모리에만 있으니 공용 기기에서는 ‘새로 녹음’으로 비워요. 친구 목소리는 허락받고, 큰 소리로 오래 듣지 않아요.",
    summaryEn:
      "Only those who want to keep a file download WAV. Clips live in memory, so clear shared devices with New recording. Ask permission before recording friends, and do not listen loudly for long.",
    question: "저장하지 않은 클립은 어디에 있고, 언제 사라지나요?",
    questionEn: "Where do unsaved clips live, and when do they disappear?",
  },
];

export const CLASSROOM_VARIABLES: Array<{ ko: string; en: string }> = [
  { ko: "속도 / 높이", en: "Rate / pitch" },
  { ko: "로봇 변조", en: "Robot wobble" },
  { ko: "에코 양 · 시간", en: "Echo mix & time" },
  { ko: "톤 (저음 ↔ 고음)", en: "Tone (low ↔ high)" },
  { ko: "음량", en: "Volume" },
];

export function stepTitle(step: ClassroomStep, language: Language = "ko"): string {
  return language === "en" ? step.titleEn : step.title;
}

export function stepSummary(step: ClassroomStep, language: Language = "ko"): string {
  return language === "en" ? step.summaryEn : step.summary;
}

export function stepQuestion(step: ClassroomStep, language: Language = "ko"): string {
  return language === "en" ? step.questionEn : step.question;
}

export function stepForElapsed(elapsedSec: number): { step: ClassroomStep; index: number } {
  const minutes = Math.max(0, elapsedSec) / 60;
  for (let i = 0; i < CLASSROOM_STEPS.length; i += 1) {
    const step = CLASSROOM_STEPS[i];
    if (minutes < step.endMin || i === CLASSROOM_STEPS.length - 1) {
      return { step, index: i };
    }
  }
  return { step: CLASSROOM_STEPS[CLASSROOM_STEPS.length - 1], index: CLASSROOM_STEPS.length - 1 };
}
