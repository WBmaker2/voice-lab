import { getPreset } from "./presets";
import type { Language } from "./types";

export type ClassDuration = 20 | 40 | 80;
export const CLASS_DURATIONS: readonly ClassDuration[] = [20, 40, 80] as const;

export type ClassFlowStep = { time: string; title: string; text: string };

function chip(): string {
  return getPreset("chipmunk").params.rate.toFixed(2);
}
function giant(): string {
  return getPreset("giant").params.rate.toFixed(2);
}
function robotHz(): number {
  return getPreset("robot").params.robotHz;
}

export function durationLabel(duration: ClassDuration, language: Language = "ko"): string {
  return language === "en" ? `${duration} min` : `${duration}분`;
}

/** Lesson flow steps for 20, 40 and 80 minute variants in both languages. */
export function buildClassFlow(duration: ClassDuration, language: Language = "ko"): ClassFlowStep[] {
  const en = language === "en";
  const c = chip();
  const g = giant();
  const hz = robotHz();

  if (duration === 20) {
    return en
      ? [
          {
            time: "0–3 min",
            title: "Warm-up · Sound has a shape",
            text: "Say one short sentence, then look only at the waveform and guess what could change.",
          },
          {
            time: "3–8 min",
            title: "Record · prepare your voice",
            text: "Record a 3–5 second sentence (or load a file). Permission is asked only when Record is pressed; recording stops automatically at 10 s.",
          },
          {
            time: "8–15 min",
            title: "Predict & compare · Chipmunk vs Giant",
            text: `Predict pitch and length first, then apply Chipmunk (×${c}) and Giant (×${g}). Check the prediction and note waveform length and height.`,
          },
          {
            time: "15–19 min",
            title: "Explain · sentence & quiz",
            text: "Build one explanation sentence, check the frequency map, and solve two Sound Quiz questions.",
          },
          {
            time: "19–20 min",
            title: "Save & wrap up",
            text: "Download WAV only if you want a copy. Clear shared devices with New recording and always ask permission before recording someone.",
          },
        ]
      : [
          {
            time: "0–3분",
            title: "워밍업 · 소리에도 모양이 있어요",
            text: "짧은 문장을 말하고, 소리 없이 파형만 보며 무엇을 바꾸면 달라질지 짝과 이야기해요.",
          },
          {
            time: "3–8분",
            title: "녹음 · 내 목소리 준비",
            text: "3~5초 문장을 녹음하거나 파일을 불러와요. 녹음 시작을 누를 때만 마이크 권한을 묻고 최대 10초에서 자동으로 멈춰요.",
          },
          {
            time: "8–15분",
            title: "예측하고 비교 · 다람쥐 vs 거인",
            text: `높이와 길이를 먼저 예측한 뒤 다람쥐(×${c})와 거인(×${g})을 차례로 적용해 예측과 실제를 확인해요. 파형의 길이와 높이를 관찰 노트에 적어요.`,
          },
          {
            time: "15–19분",
            title: "설명 만들기 · 문장과 퀴즈",
            text: "설명 문장을 하나 만들고 주파수 지도로 확인한 뒤, 소리 원리 퀴즈 2문항을 풀어요.",
          },
          {
            time: "19–20분",
            title: "저장과 정리",
            text: "원하는 사람만 WAV로 저장해요. 공용 기기에서는 새로 녹음으로 비우고, 친구 목소리는 허락받고 녹음해요.",
          },
        ];
  }

  if (duration === 80) {
    return en
      ? [
          {
            time: "0–5 min",
            title: "Warm-up · Sound has a shape",
            text: "Share what students already know about pitch, loudness and length. Show a waveform without sound and collect questions.",
          },
          {
            time: "5–15 min",
            title: "Record · my voice & inquiry question",
            text: "Record a 3–5 second sentence (or load a file). Each pair writes one testable question about changing the voice.",
          },
          {
            time: "15–25 min",
            title: "Predict & compare · Chipmunk vs Giant",
            text: `Use prediction mode: guess pitch and length, then apply Chipmunk (×${c}) and Giant (×${g}). Compare share links and length ratios.`,
          },
          {
            time: "25–45 min",
            title: "Lab inquiry round 1 · one variable per group",
            text: `Groups choose one variable: rate/pitch, filters, robot wobble (${hz} Hz), echo, or body/pitch (beta). Record values and waveform evidence, then save the recipe in My recipes.`,
          },
          {
            time: "45–60 min",
            title: "Station rotation · share & reproduce",
            text: "Rotate through four stations (rate, filter, robot, echo). Share a recipe link or QR code and reproduce another group's result on your own voice.",
          },
          {
            time: "60–70 min",
            title: "Inquiry mission · observation note",
            text: "Pick a mission (or a custom mission link). Insert measurements, write the sentence explanation and self-assess with the rubric.",
          },
          {
            time: "70–78 min",
            title: "Explain · quiz & presentations",
            text: "Solve the four Sound Quiz questions and present one finding: “We changed ___ by ___ so the waveform became ___.”",
          },
          {
            time: "78–80 min",
            title: "Save & wrap up · consent and safety",
            text: "Download WAV/PNG only if wanted. Clear shared devices with New recording; get permission before recording others and listen at a low volume.",
          },
        ]
      : [
          {
            time: "0–5분",
            title: "들어가기 · 소리에도 모양이 있어요",
            text: "높이·크기·길이에 대해 알고 있는 것을 나누고, 소리 없이 파형만 보고 궁금한 점을 모아요.",
          },
          {
            time: "5–15분",
            title: "녹음 · 내 목소리와 탐구 질문",
            text: "3~5초 문장을 녹음하거나 파일을 불러와요. 짝과 함께 목소리를 바꿀 때 확인할 수 있는 질문을 하나씩 만들어요.",
          },
          {
            time: "15–25분",
            title: "예측하고 비교 · 다람쥐 vs 거인",
            text: `예측 모드로 높이와 길이를 먼저 예측한 뒤 다람쥐(×${c})와 거인(×${g})을 적용해요. 공유 링크와 길이 비율을 비교해요.`,
          },
          {
            time: "25–45분",
            title: "실험실 1차 탐구 · 모둠별 변인 하나",
            text: `모둠은 속도/높이, 필터, 로봇 변조(${hz}Hz), 에코, 바디·피치(베타) 중 하나를 골라 실험해요. 바꾼 값과 파형 근거를 기록하고 ‘내 설정’에 저장해요.`,
          },
          {
            time: "45–60분",
            title: "스테이션 순환 · 공유와 재현",
            text: "네 스테이션(속도·필터·로봇·에코)을 돌며 다른 모둠의 공유 링크나 QR 코드를 내 목소리에 적용해 결과를 재현해요.",
          },
          {
            time: "60–70분",
            title: "탐구 미션 · 관찰 노트",
            text: "미션(또는 커스텀 미션 링크)을 골라 측정값을 넣고, 설명 문장을 만든 뒤 루브릭으로 스스로 평가해요.",
          },
          {
            time: "70–78분",
            title: "설명 만들기 · 퀴즈와 발표",
            text: "소리 원리 퀴즈 4문항을 풀고, 모둠별로 “우리는 ○○을 ○○만큼 바꿨더니 파형이 ○○해졌다”를 발표해요.",
          },
          {
            time: "78–80분",
            title: "저장과 정리 · 허락과 안전",
            text: "원하는 사람만 WAV·PNG로 저장해요. 공용 기기는 새로 녹음으로 비우고, 친구 목소리는 허락받고 큰 소리로 오래 듣지 않아요.",
          },
        ];
  }

  return en
    ? [
        {
          time: "0–5 min",
          title: "Warm-up · Sound has a shape",
          text: "Say a short sentence, then discuss in pairs what might differ using only the waveform. “Today we will reshape this waveform ourselves.”",
        },
        {
          time: "5–12 min",
          title: "Record · prepare your voice",
          text: "Record a 3–5 second sentence. The microphone permission appears only after pressing Record, and it auto-stops at 10 s. No microphone? Load an audio file instead.",
        },
        {
          time: "12–22 min",
          title: "Compare presets · Chipmunk vs Giant",
          text: `Apply Chipmunk (×${c}) and Giant (×${g}) in turn, switching between original and transformed. Record waveform length, height and how each sounds. Ask: “Does fast playback change only pitch, or length too?”`,
        },
        {
          time: "22–32 min",
          title: "Lab inquiry · one variable at a time",
          text: `Groups take one variable: rate/pitch, robot wobble (${hz} Hz), echo mix & time, tone (low ↔ high), or volume. Record values and waveform changes, then share the recipe with another group using the share link.`,
        },
        {
          time: "32–38 min",
          title: "Explain · quiz & one-sentence science",
          text: "Solve the four Sound Quiz questions, then each group explains one effect: “We changed ___ by ___ and the waveform became ___.” Name that Robot wobbles amplitude at a steady rate.",
        },
        {
          time: "38–40 min",
          title: "Save & wrap up · consent and safety",
          text: "Only those who want a file press Download WAV. Clips live in memory, so clear shared devices with New recording. Ask permission before recording friends, and never listen loudly for long.",
        },
      ]
    : [
        {
          time: "0–5분",
          title: "들어가기 · 소리도 ‘모양’이 있어요",
          text: "짧은 문장을 말하게 하고, 소리 없이 파형만 보고 무엇이 다른지 짝과 이야기한다. “오늘은 이 파형을 내 손으로 바꿔 봅니다.”",
        },
        {
          time: "5–12분",
          title: "녹음 · 내 목소리 준비",
          text: "3~5초 문장을 녹음한다. 녹음 시작을 누를 때만 마이크 권한을 묻고, 최대 10초에서 자동으로 멈춘다. 마이크가 없으면 오디오 파일 불러오기로 대체한다.",
        },
        {
          time: "12–22분",
          title: "프리셋 비교 · 다람쥐 vs 거인",
          text: `다람쥐(×${c})와 거인(×${g})을 차례로 적용하고 원본과 번갈아 듣는다. 파형의 길이와 높이, 들리는 느낌을 관찰 노트에 적는다. “빠르게 하면 높이만 바뀔까, 길이도 바뀔까?”`,
        },
        {
          time: "22–32분",
          title: "실험실 탐구 · 한 번에 하나만 바꾸기",
          text: `모둠별로 변인을 하나씩 맡는다: 속도/높이, 로봇 변조(${hz}Hz), 에코 양·시간, 톤(저음↔고음), 음량. 바꾼 값과 파형의 변화를 기록하고 공유 링크로 같은 설정을 친구에게 전한다.`,
        },
        {
          time: "32–38분",
          title: "원리 정리 · 퀴즈와 설명 만들기",
          text: "소리 원리 퀴즈 4문항을 풀고, 모둠별로 한 효과를 골라 “우리는 ○○을 ○○만큼 바꿨더니 파형이 ○○해졌다” 문장으로 설명한다. 로봇은 진폭이 규칙적으로 떨린다는 점을 짚어 준다.",
        },
        {
          time: "38–40분",
          title: "저장과 정리 · 허락과 안전",
          text: "원하는 학생만 WAV 내려받기로 저장한다. 클립은 메모리에만 있으므로 공용 기기에서는 새로 녹음으로 비운다. 친구 목소리는 허락받고, 큰 소리로 오래 듣지 않는다.",
        },
      ];
}
