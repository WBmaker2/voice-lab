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

export type ClassroomMode = "standard" | "rotation";

export const ROTATION_STEPS: ClassroomStep[] = [
  {
    id: "rotation-intro",
    startMin: 0,
    endMin: 4,
    title: "모둠 순환 시작 · 역할 나누기",
    titleEn: "Rotation start · share the roles",
    summary:
      "네 명이 한 모둠이 되어 역할 카드(조작·기록·발표·시간)를 하나씩 맡아요. 8분마다 다음 스테이션으로 옮겨요.",
    summaryEn:
      "Form groups of four and take one role card each (operator, recorder, presenter, timekeeper). Move to the next station every 8 minutes.",
    question: "우리 모둠의 역할은 각각 무엇이고, 8분 동안 무엇을 기록할까요?",
    questionEn: "What is each person's role, and what will we record in eight minutes?",
  },
  {
    id: "station-rate",
    startMin: 4,
    endMin: 12,
    title: "스테이션 1 · 속도와 높이",
    titleEn: "Station 1 · Speed and pitch",
    summary:
      "다람쥐(×1.70)와 거인(×0.65)을 바꿔 보며 파형의 길이와 높이가 함께 변하는지 확인해요. 예측 카드에 먼저 적어요.",
    summaryEn:
      "Switch between Chipmunk (×1.70) and Giant (×0.65) and check whether waveform length and height change together. Write a prediction first.",
    question: "속도를 바꾸면 높이와 길이는 각각 어떻게 달라지나요?",
    questionEn: "When speed changes, how do pitch and length each change?",
  },
  {
    id: "station-filter",
    startMin: 12,
    endMin: 20,
    title: "스테이션 2 · 필터(톤)",
    titleEn: "Station 2 · Filters (tone)",
    summary:
      "톤 슬라이더를 왼쪽(로우패스)과 오른쪽(하이패스)으로 움직이고, 고급 효과에서 하이패스·로우패스 값을 직접 바꿔요. 주파수 지도로 남는 소리를 확인해요.",
    summaryEn:
      "Move the tone slider left (low-pass) and right (high-pass), or set high-pass/low-pass directly in Advanced effects. Check what remains on the frequency map.",
    question: "필터가 줄인 소리는 어느 주파수 대역이고, 왜 사람 목소리는 여전히 들릴까요?",
    questionEn: "Which frequency band did the filter reduce, and why can we still hear the voice?",
  },
  {
    id: "station-robot",
    startMin: 20,
    endMin: 28,
    title: "스테이션 3 · 로봇 변조",
    titleEn: "Station 3 · Robot wobble",
    summary:
      "로봇 변조 양을 0%·50%·100%로 바꾸고, 고급 효과에서 로봇 주파수(Hz)를 바꿔 파형 높낮이의 떨림을 관찰해요.",
    summaryEn:
      "Try robot depth at 0%, 50% and 100%, then change the robot frequency (Hz) in Advanced effects and watch the amplitude wobble.",
    question: "로봇 주파수를 두 배로 바꾸면 1초에 떨리는 횟수는 어떻게 달라지나요?",
    questionEn: "If you double the robot frequency, how does the number of wobbles per second change?",
  },
  {
    id: "station-echo",
    startMin: 28,
    endMin: 36,
    title: "스테이션 4 · 에코",
    titleEn: "Station 4 · Echo",
    summary:
      "에코 시간을 50ms와 600ms로 바꾸고 에코 양을 0%·40%로 조절해요. 파형 오른쪽 끝의 꼬리 길이를 비교해요.",
    summaryEn:
      "Set echo time to 50ms and 600ms, then echo mix to 0% and 40%. Compare the length of the tail on the right of the waveform.",
    question: "에코 시간과 에코 양은 파형의 오른쪽 끝 길이에 각각 어떤 영향을 주나요?",
    questionEn: "How do echo time and echo mix each affect the length of the waveform tail?",
  },
  {
    id: "rotation-wrap",
    startMin: 36,
    endMin: 40,
    title: "정리 · 한 문장으로 나누기",
    titleEn: "Wrap-up · share in one sentence",
    summary:
      "모둠별로 가장 인상 깊었던 스테이션을 골라 “우리는 ○○을 ○○만큼 바꿨더니 ○○해졌다” 문장으로 나눠요.",
    summaryEn:
      "Each group picks its most interesting station and shares: “We changed ___ by ___ and it became ___.”",
    question: "네 스테이션 중 파형 변화가 가장 분명했던 것은 어디였나요?",
    questionEn: "At which station was the waveform change clearest?",
  },
];

export const CLASSROOM_ROLES: Array<{ ko: string; en: string; dutyKo: string; dutyEn: string }> = [
  { ko: "조작", en: "Operator", dutyKo: "슬라이더와 프리셋을 직접 바꿔요.", dutyEn: "Changes sliders and presets." },
  { ko: "기록", en: "Recorder", dutyKo: "바꾼 값과 파형 변화를 노트에 적어요.", dutyEn: "Writes values and waveform changes in the note." },
  { ko: "발표", en: "Presenter", dutyKo: "한 문장 설명을 준비해 모둠을 대신해 말해요.", dutyEn: "Prepares and shares the one-sentence explanation." },
  { ko: "시간", en: "Timekeeper", dutyKo: "8분 타이머를 확인하고 다음 스테이션을 안내해요.", dutyEn: "Watches the 8-minute timer and calls the move." },
];

export const STATION_CARDS: Array<{ ko: string; en: string; questionKo: string; questionEn: string }> = [
  {
    ko: "속도와 높이",
    en: "Speed & pitch",
    questionKo: "바꾼 속도 값: ________  파형 길이 변화: ________",
    questionEn: "Rate value: ________  Waveform length change: ________",
  },
  {
    ko: "필터(톤)",
    en: "Filters (tone)",
    questionKo: "남는 대역(Hz): ________  줄어든 소리: ________",
    questionEn: "Remaining band (Hz): ________  Reduced sound: ________",
  },
  {
    ko: "로봇 변조",
    en: "Robot wobble",
    questionKo: "로봇 양·주파수: ________  떨림 관찰: ________",
    questionEn: "Depth & frequency: ________  Wobble observation: ________",
  },
  {
    ko: "에코",
    en: "Echo",
    questionKo: "에코 시간·양: ________  꼬리 길이 변화: ________",
    questionEn: "Echo time & mix: ________  Tail change: ________",
  },
];

export function stepsForMode(mode: ClassroomMode): ClassroomStep[] {
  return mode === "rotation" ? ROTATION_STEPS : CLASSROOM_STEPS;
}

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

export function stepForElapsed(
  elapsedSec: number,
  steps: ClassroomStep[] = CLASSROOM_STEPS,
): { step: ClassroomStep; index: number } {
  const minutes = Math.max(0, elapsedSec) / 60;
  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    if (minutes < step.endMin || i === steps.length - 1) {
      return { step, index: i };
    }
  }
  return { step: steps[steps.length - 1], index: steps.length - 1 };
}
