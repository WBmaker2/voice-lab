export type QuizQuestion = {
  id: string;
  topic: string;
  topicEn: string;
  prompt: string;
  promptEn: string;
  options: [string, string, string, string];
  optionsEn: [string, string, string, string];
  answerIndex: number;
  explanation: string;
  explanationEn: string;
};

/** Four questions. Results stay in memory only and are never persisted. */
export const QUIZ_QUESTIONS: readonly QuizQuestion[] = [
  {
    id: "speed",
    topic: "속도와 높이",
    topicEn: "Speed & pitch",
    prompt: "다람쥐 목소리처럼 재생 속도를 1.70배로 빠르게 하면 어떻게 될까요?",
    promptEn: "What happens when the playback rate is raised to 1.70× like the Chipmunk voice?",
    options: [
      "높이와 길이가 함께 변해요",
      "높이만 높아지고 길이는 그대로예요",
      "높이만 낮아지고 길이는 그대로예요",
      "아무 변화도 없어요",
    ],
    optionsEn: [
      "Pitch and length both change",
      "Only pitch rises; length stays the same",
      "Only pitch drops; length stays the same",
      "Nothing changes",
    ],
    answerIndex: 0,
    explanation:
      "테이프를 빨리 감을 때처럼 높이와 길이가 함께 변해요. 10초 목소리는 약 5.9초로 짧아지고 높아져요.",
    explanationEn:
      "Just like fast-forwarding a tape, pitch and length change together. A 10-second voice becomes about 5.9 seconds long and sounds higher.",
  },
  {
    id: "filter",
    topic: "하이패스 필터",
    topicEn: "High-pass filter",
    prompt: "하이패스 필터를 통과한 소리는 어떻게 달라질까요?",
    promptEn: "How does sound change after passing through a high-pass filter?",
    options: [
      "낮은 소리가 줄어들어 가볍게 들려요",
      "높은 소리가 모두 사라져요",
      "소리가 항상 느려져요",
      "에코가 세 번 생겨요",
    ],
    optionsEn: [
      "Low sounds are reduced, so it sounds lighter",
      "All high sounds disappear",
      "The sound always becomes slower",
      "An echo appears three times",
    ],
    answerIndex: 0,
    explanation:
      "하이패스 필터는 기준보다 낮은 주파수의 소리를 줄여요. 다람쥐 효과의 180Hz 하이패스처럼 낮은 웅웅거림을 덜어 목소리를 가볍게 만들어요.",
    explanationEn:
      "A high-pass filter reduces frequencies below its cutoff. Like the 180Hz high-pass in Chipmunk, it removes low rumble and makes the voice lighter.",
  },
  {
    id: "echo",
    topic: "에코와 리버브",
    topicEn: "Echo & reverb",
    prompt: "에코(메아리) 효과는 원래 소리에 무엇을 더하나요?",
    promptEn: "What does an echo effect add to the original sound?",
    options: [
      "조금 늦게 도착하는 같은 소리의 반복",
      "원래 소리보다 아주 높은 새 소리",
      "전혀 다른 사람의 목소리",
      "소리를 완전히 없애는 것",
    ],
    optionsEn: [
      "Repeats of the same sound arriving a little later",
      "A brand-new sound much higher than the original",
      "A completely different person's voice",
      "Removing the sound completely",
    ],
    answerIndex: 0,
    explanation:
      "소리가 벽에 부딪혀 늦게 돌아오는 것처럼, 같은 소리를 일정 시간 뒤에 겹쳐요. 되돌아오는 비율(피드백)이 클수록 메아리가 여러 번 남아요.",
    explanationEn:
      "Like sound bouncing off a wall and returning late, the same sound is layered after a delay. A higher feedback value leaves more repeats.",
  },
  {
    id: "robot",
    topic: "진폭 변조",
    topicEn: "Amplitude modulation",
    prompt: "로봇 목소리는 어떤 방법으로 기계적인 느낌을 만드나요?",
    promptEn: "How does the Robot voice create its mechanical feel?",
    options: [
      "목소리를 아주 작게 만든다",
      "45Hz처럼 빠르게 진폭을 떨리게 한다",
      "높은 소리만 남긴다",
      "10초를 20초로 늘린다",
    ],
    optionsEn: [
      "It makes the voice very quiet",
      "It wobbles the amplitude rapidly, around 45Hz",
      "It keeps only high sounds",
      "It stretches 10 seconds into 20",
    ],
    answerIndex: 1,
    explanation:
      "진폭을 빠르고 규칙적으로 떨면 원래 목소리에 기계적인 떨림이 더해져요. 로봇 효과는 속도와 높이는 그대로 두고 진폭과 음색을 바꿔요.",
    explanationEn:
      "Wobbling the amplitude quickly and regularly adds a mechanical tremolo. Robot keeps speed and pitch the same while changing amplitude and tone.",
  },
];

export function quizTopic(question: QuizQuestion, language: "ko" | "en"): string {
  return language === "en" ? question.topicEn : question.topic;
}

export function quizPrompt(question: QuizQuestion, language: "ko" | "en"): string {
  return language === "en" ? question.promptEn : question.prompt;
}

export function quizOptions(question: QuizQuestion, language: "ko" | "en"): [string, string, string, string] {
  return language === "en" ? question.optionsEn : question.options;
}

export function quizExplanation(question: QuizQuestion, language: "ko" | "en"): string {
  return language === "en" ? question.explanationEn : question.explanation;
}
