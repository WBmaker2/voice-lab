import { cloneParams } from "./params";
import { getPreset } from "./presets";
import type { EffectParams, Language } from "./types";

export type Mission = {
  id: string;
  title: string;
  titleEn: string;
  goal: string;
  goalEn: string;
  steps: string[];
  stepsEn: string[];
  question: string;
  questionEn: string;
  labLabel: string;
  labLabelEn: string;
  labParams: EffectParams;
};

function paramsFor(presetId: Parameters<typeof getPreset>[0]): EffectParams {
  return cloneParams(getPreset(presetId).params);
}

export const MISSIONS: Mission[] = [
  {
    id: "chipmunk-vs-giant",
    title: "다람쥐와 거인의 길이 비교",
    titleEn: "Chipmunk vs Giant: compare the length",
    goal: "같은 목소리에 두 효과를 적용하고 파형의 길이와 높낮이가 어떻게 함께 변하는지 비교해요.",
    goalEn: "Apply two effects to the same voice and compare how length and pitch change together.",
    steps: [
      "목소리를 녹음하거나 오디오 파일을 불러와요.",
      "다람쥐를 적용하고 변신 길이와 들리는 느낌을 적어요.",
      "거인을 적용하고 변신 길이와 들리는 느낌을 적어요.",
      "두 결과를 원본 길이와 비교해요.",
    ],
    stepsEn: [
      "Record a voice or load an audio file.",
      "Apply Chipmunk and note the result length and how it sounds.",
      "Apply Giant and note the result length and how it sounds.",
      "Compare both results with the original length.",
    ],
    question: "빠르게 재생하면 높이만 바뀔까요, 길이도 함께 바뀔까요?",
    questionEn: "When you play faster, does only the pitch change, or the length too?",
    labLabel: "다람쥐 설정에서 더 실험하기",
    labLabelEn: "Explore further from the Chipmunk settings",
    labParams: paramsFor("chipmunk"),
  },
  {
    id: "phone-band",
    title: "전화기 속에 남는 소리",
    titleEn: "What survives a phone call?",
    goal: "전화기 효과를 적용하고 주파수 지도에서 사라지는 소리와 남는 소리를 찾아요.",
    goalEn: "Apply Phone and use the frequency map to find which sounds disappear and which remain.",
    steps: [
      "목소리를 준비하고 전화기를 적용해요.",
      "결과 화면에서 ‘주파수 지도’를 눌러 원본과 비교해요.",
      "낮은 소리와 높은 소리 중 무엇이 사라졌는지 적어요.",
      "사람 목소리가 잘 들리는 대역(약 400~3,200Hz)과 비교해요.",
    ],
    stepsEn: [
      "Prepare a voice and apply Phone.",
      "On the result screen, switch to Frequency map and compare with the original.",
      "Note which low and high sounds disappeared.",
      "Compare with the speech band (about 400–3,200Hz).",
    ],
    question: "전화기 효과에서 남는 주파수 대역은 어디이고, 왜 그럴까요?",
    questionEn: "Which frequency band remains in the Phone effect, and why?",
    labLabel: "전화기 설정에서 더 실험하기",
    labLabelEn: "Explore further from the Phone settings",
    labParams: paramsFor("phone"),
  },
  {
    id: "echo-tail",
    title: "에코의 끝을 관찰해요",
    titleEn: "Watch the end of an echo",
    goal: "에코 시간과 양을 바꾸며 파형의 오른쪽 끝, 즉 울림 꼬리가 어떻게 달라지는지 관찰해요.",
    goalEn: "Change echo time and mix to observe how the right-hand tail of the waveform grows.",
    steps: [
      "동굴 프리셋을 적용해 파형의 꼬리를 확인해요.",
      "실험실에서 에코 시간을 50ms와 600ms로 각각 바꿔요.",
      "에코 양을 0%로 하고 꼬리가 사라지는지 확인해요.",
      "에코 시간·양과 파형 길이의 관계를 적어요.",
    ],
    stepsEn: [
      "Apply Cave and look at the tail of the waveform.",
      "In the Lab, try echo time at 50ms and then 600ms.",
      "Set echo mix to 0% and check whether the tail disappears.",
      "Write how echo time, echo mix and waveform length are related.",
    ],
    question: "에코 시간을 길게 하면 파형의 오른쪽 끝은 어떻게 달라지나요?",
    questionEn: "What happens to the right end of the waveform when echo time gets longer?",
    labLabel: "동굴 설정에서 더 실험하기",
    labLabelEn: "Explore further from the Cave settings",
    labParams: paramsFor("cave"),
  },
  {
    id: "robot-wobble",
    title: "로봇의 떨림을 세어 봐요",
    titleEn: "Count the robot's wobble",
    goal: "로봇 변조의 세기를 바꾸며 파형 높이(진폭)가 규칙적으로 떨리는 모습을 관찰해요.",
    goalEn: "Change robot depth and watch the waveform amplitude wobble in a regular pattern.",
    steps: [
      "로봇 프리셋을 적용하고 파형의 높낮이 변화를 봐요.",
      "실험실에서 로봇 변조를 0%, 35%, 100%로 바꿔요.",
      "고급 효과에서 로봇 주파수(Hz)를 바꿔 떨림의 빠르기를 비교해요.",
      "진폭이 떨리는 까닭을 한 문장으로 설명해요.",
    ],
    stepsEn: [
      "Apply Robot and observe how the waveform height changes.",
      "In the Lab, try robot depth at 0%, 35% and 100%.",
      "In Advanced effects, change the robot frequency (Hz) and compare the wobble speed.",
      "Explain in one sentence why the amplitude wobbles.",
    ],
    question: "로봇 목소리에서 진폭은 어떤 규칙으로 변하나요?",
    questionEn: "What pattern does the amplitude follow in a robot voice?",
    labLabel: "로봇 설정에서 더 실험하기",
    labLabelEn: "Explore further from the Robot settings",
    labParams: paramsFor("robot"),
  },
];

export function getMission(id: string): Mission {
  return MISSIONS.find((mission) => mission.id === id) ?? MISSIONS[0];
}

export function missionTitle(mission: Mission, language: Language = "ko"): string {
  return language === "en" ? mission.titleEn : mission.title;
}

export function missionGoal(mission: Mission, language: Language = "ko"): string {
  return language === "en" ? mission.goalEn : mission.goal;
}

export function missionSteps(mission: Mission, language: Language = "ko"): string[] {
  return language === "en" ? mission.stepsEn : mission.steps;
}

export function missionQuestion(mission: Mission, language: Language = "ko"): string {
  return language === "en" ? mission.questionEn : mission.question;
}

export function missionLabLabel(mission: Mission, language: Language = "ko"): string {
  return language === "en" ? mission.labLabelEn : mission.labLabel;
}
