import { clampParams, formatPercent } from "./params";
import type { EffectParams, Preset, PresetId } from "./types";

function n(value: number): string {
  return Math.round(value).toLocaleString("ko-KR");
}

function createPreset(config: {
  id: PresetId;
  label: string;
  description: string;
  tier: "core" | "extra";
  params: Partial<EffectParams>;
  explanation: (p: EffectParams) => [string, string, string];
  chips: (p: EffectParams) => string[];
}): Preset {
  const params = clampParams({ echoFeedback: 0, ...config.params });
  return {
    id: config.id,
    label: config.label,
    description: config.description,
    icon: config.id,
    accentVar: `--fx-${config.id}`,
    params,
    explanation: config.explanation(params),
    chips: config.chips(params),
    tier: config.tier,
  };
}

export const CORE_PRESETS: Preset[] = [
  createPreset({
    id: "chipmunk",
    label: "다람쥐",
    description: "빠르게 재생해 높고 빠르게 들려요",
    tier: "core",
    params: {
      rate: 1.7,
      highpassHz: 180,
      echoMs: 200,
      echoFeedback: 0,
    },
    explanation: (p) => [
      `재생 속도를 ${p.rate.toFixed(2)}배로 올려요. 테이프를 빨리 감으면 목소리가 높고 빠르게 들리는 것과 같아요.`,
      `길이도 약 ${(1 / p.rate).toFixed(2)}배로 짧아져요. 높이만 바뀌는 게 아니라 말하는 속도도 함께 빨라져요.`,
      `${n(p.highpassHz)}Hz보다 낮은 소리를 덜어내 목소리를 가볍고 또렷하게 만들어요.`,
    ],
    chips: (p) => [`속도 ${p.rate.toFixed(2)}×`, `하이패스 ${n(p.highpassHz)}Hz`],
  }),
  createPreset({
    id: "giant",
    label: "거인",
    description: "느리게 재생해 낮고 묵직하게 들려요",
    tier: "core",
    params: {
      rate: 0.65,
      lowpassHz: 1200,
      echoMix: 0.12,
      echoMs: 40,
      echoFeedback: 0.15,
    },
    explanation: (p) => [
      `재생 속도를 ${p.rate.toFixed(2)}배로 낮춰요. 테이프를 천천히 돌리면 목소리가 낮고 느리게 들려요.`,
      `길이도 약 ${(1 / p.rate).toFixed(2)}배로 길어져요. 속도와 높이는 함께 움직여요.`,
      `${n(p.lowpassHz)}Hz보다 높은 소리를 줄여 묵직하게 만들고, ${n(p.echoMs)}ms 짧은 울림을 ${formatPercent(p.echoMix)}만큼 더해요.`,
    ],
    chips: (p) => [`속도 ${p.rate.toFixed(2)}×`, `로우패스 ${n(p.lowpassHz)}Hz`, `울림 ${formatPercent(p.echoMix)}`],
  }),
  createPreset({
    id: "robot",
    label: "로봇",
    description: "규칙적으로 떨리는 기계 소리를 더해요",
    tier: "core",
    params: {
      rate: 1,
      robotMix: 0.6,
      robotHz: 45,
      echoMix: 0.2,
      echoMs: 25,
      echoFeedback: 0.1,
      bandpassLowHz: 500,
      bandpassHighHz: 2800,
    },
    explanation: (p) => [
      `${p.robotHz}Hz로 진폭을 규칙적으로 떨리게 해 기계적인 느낌을 더했어요. 목소리가 작아졌다 커졌다를 1초에 45번 반복해요.`,
      `${n(p.bandpassLowHz)}~${n(p.bandpassHighHz)}Hz 중간 대역만 남겨 또렷하게 들리게 했어요.`,
      "속도와 높이는 그대로라서 말하는 리듬은 유지돼요.",
    ],
    chips: (p) => [`진폭 ${p.robotHz}Hz`, `변조 ${formatPercent(p.robotMix)}`, `밴드 ${n(p.bandpassLowHz)}–${n(p.bandpassHighHz)}Hz`],
  }),
  createPreset({
    id: "cave",
    label: "동굴",
    description: "긴 메아리를 여러 번 겹쳐요",
    tier: "core",
    params: {
      rate: 1,
      echoMix: 0.4,
      echoMs: 280,
      echoFeedback: 0.45,
      lowpassHz: 900,
    },
    explanation: (p) => [
      `${n(p.echoMs)}ms 간격으로 메아리를 여러 번 겹쳐요. 소리가 벽에 부딪혀 조금 늦게 돌아오는 것처럼 들려요.`,
      `되돌아오는 소리를 ${formatPercent(p.echoFeedback)}씩 남겨 긴 울림을 만들어요.`,
      `${n(p.lowpassHz)}Hz보다 높은 소리를 줄여 동굴 속처럼 부드럽고 어둡게 들려요.`,
    ],
    chips: (p) => [`메아리 ${n(p.echoMs)}ms`, `되돌림 ${formatPercent(p.echoFeedback)}`, `로우패스 ${n(p.lowpassHz)}Hz`],
  }),
  createPreset({
    id: "phone",
    label: "전화기",
    description: "좁은 대역만 남겨 전화기처럼 들려요",
    tier: "core",
    params: {
      rate: 1,
      highpassHz: 400,
      lowpassHz: 3200,
      drive: 2.5,
      echoMs: 200,
      echoFeedback: 0,
    },
    explanation: (p) => [
      `${n(p.highpassHz)}Hz보다 낮은 소리와 ${n(p.lowpassHz)}Hz보다 높은 소리를 잘라내요.`,
      "사람 목소리가 잘 들리는 좁은 대역(약 400~3,200Hz)만 남아 전화기 너머처럼 들려요.",
      `부드러운 왜곡(drive ${p.drive})을 더해 작은 스피커에서 나는 느낌을 살짝 보태요.`,
    ],
    chips: (p) => [`하이패스 ${n(p.highpassHz)}Hz`, `로우패스 ${n(p.lowpassHz)}Hz`, `drive ${p.drive}`],
  }),
];

export const EXTRA_PRESETS: Preset[] = [
  createPreset({
    id: "space",
    label: "우주",
    description: "긴 리버브로 넓고 아득하게 퍼져요",
    tier: "extra",
    params: {
      rate: 0.92,
      highpassHz: 120,
      lowpassHz: 4800,
      echoMix: 0.22,
      echoMs: 420,
      echoFeedback: 0.35,
      reverbMix: 0.55,
      reverbSec: 2.8,
    },
    explanation: (p) => [
      `${p.reverbSec}초 동안 사라지는 긴 리버브로 소리가 넓게 퍼져요.`,
      `낮은 반사(에코 ${n(p.echoMs)}ms, ${formatPercent(p.echoMix)})와 겹쳐져 우주처럼 아득한 공간감을 만들어요.`,
      `속도/높이를 ${p.rate.toFixed(2)}배로 살짝 낮추고 ${n(p.highpassHz)}Hz 아래를 덜어내 여운을 더해요.`,
    ],
    chips: (p) => [`리버브 ${p.reverbSec}초`, `에코 ${n(p.echoMs)}ms`, `속도 ${p.rate.toFixed(2)}×`],
  }),
  createPreset({
    id: "bathroom",
    label: "욕실",
    description: "타일 벽에 부딪힌 짧은 반사가 더해져요",
    tier: "extra",
    params: {
      rate: 1,
      highpassHz: 180,
      lowpassHz: 5200,
      echoMix: 0.22,
      echoMs: 55,
      echoFeedback: 0.28,
      reverbMix: 0.32,
      reverbSec: 0.55,
    },
    explanation: (p) => [
      `${p.reverbSec}초의 짧은 반사로 타일 벽에 부딪힌 듯한 울림을 더해요.`,
      `${n(p.echoMs)}ms 간격의 짧은 메아리를 ${formatPercent(p.echoMix)} 섞어 밝고 작은 공간처럼 들리게 해요.`,
      `${n(p.lowpassHz)}Hz보다 높은 소리를 줄여 부드러운 울림을 만들어요.`,
    ],
    chips: (p) => [`반사 ${p.reverbSec}초`, `에코 ${n(p.echoMs)}ms`, `로우패스 ${n(p.lowpassHz)}Hz`],
  }),
  createPreset({
    id: "chorus",
    label: "합창",
    description: "살짝 어긋난 세 목소리가 겹쳐 풍성해져요",
    tier: "extra",
    params: {
      rate: 1,
      highpassHz: 90,
      lowpassHz: 8500,
      reverbMix: 0.16,
      reverbSec: 0.7,
      chorusMix: 0.8,
      chorusCents: 16,
    },
    explanation: (p) => [
      `원래 목소리에 ±${p.chorusCents}센트씩 높고 낮은 두 목소리를 더해 세 겹으로 만들어요.`,
      `세 목소리가 아주 조금씩 어긋나면서 겹쳐져 합창처럼 풍성하게 들려요. 합창 성부를 ${formatPercent(p.chorusMix)} 섞었어요.`,
      "속도와 높이는 그대로 두어 말의 리듬을 지켜요.",
    ],
    chips: (p) => [`3성 ±${p.chorusCents}센트`, `합창 ${formatPercent(p.chorusMix)}`, `리버브 ${p.reverbSec}초`],
  }),
  createPreset({
    id: "whisper",
    label: "속삭임",
    description: "낮은 소리를 걷어내 숨결처럼 가볍게 들려요",
    tier: "extra",
    params: {
      rate: 1.02,
      highpassHz: 1100,
      lowpassHz: 7500,
      echoMix: 0.05,
      echoMs: 24,
      echoFeedback: 0,
      volume: 0.82,
    },
    explanation: (p) => [
      `${n(p.highpassHz)}Hz보다 낮은 소리를 걷어내 두껍고 묵직한 느낌을 줄여요.`,
      `${n(p.lowpassHz)}Hz보다 높은 소리도 부드럽게 다듬어 숨결처럼 가볍게 만들어요.`,
      `음량을 ${formatPercent(p.volume)}로 낮추고 속도를 ${p.rate.toFixed(2)}배로 살짝 올려 귀에 부담 없이 들리게 해요.`,
    ],
    chips: (p) => [`하이패스 ${n(p.highpassHz)}Hz`, `음량 ${formatPercent(p.volume)}`, `속도 ${p.rate.toFixed(2)}×`],
  }),
];

export const PRESETS: Preset[] = [...CORE_PRESETS, ...EXTRA_PRESETS];

export const PRESET_MAP: Record<PresetId, Preset> = PRESETS.reduce((map, preset) => {
  map[preset.id] = preset;
  return map;
}, {} as Record<PresetId, Preset>);

export function isPresetId(value: unknown): value is PresetId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(PRESET_MAP, value);
}

export function getPreset(id: PresetId): Preset {
  return PRESET_MAP[id];
}
