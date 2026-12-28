import { clampParams, DEFAULT_EFFECT_PARAMS } from "./params";
import { getPreset, isPresetId } from "./presets";
import type { EffectParams, Language, PresetId } from "./types";

export type Recipe = {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  icon: PresetId;
  accentCode: PresetId;
  params: EffectParams;
};

function recipeParams(presetId: PresetId, overrides: Partial<EffectParams>): EffectParams {
  return clampParams({ ...getPreset(presetId).params, ...overrides });
}

export const RECIPES: Recipe[] = [
  {
    id: "radio-dj",
    name: "라디오 DJ",
    nameEn: "Radio DJ",
    description: "좁은 방송 대역과 살짝 눌린 목소리, 짧은 스튜디오 울림이 섞여요.",
    descriptionEn: "A tight broadcast band with a touch of drive and a short studio slap.",
    icon: "phone",
    accentCode: "phone",
    params: recipeParams("phone", {
      rate: 1.04,
      highpassHz: 300,
      lowpassHz: 3400,
      drive: 1.4,
      echoMix: 0.08,
      echoMs: 90,
      echoFeedback: 0.18,
      bodyShift: 0.08,
    }),
  },
  {
    id: "alien-visitor",
    name: "외계인 손님",
    nameEn: "Alien Visitor",
    description: "로봇 떨림과 합창, 피치 변조가 겹쳐 우주선에서 온 목소리처럼 들려요.",
    descriptionEn: "Robot wobble, chorus and a small pitch lift create a visitor from another planet.",
    icon: "robot",
    accentCode: "robot",
    params: recipeParams("robot", {
      rate: 0.86,
      robotMix: 0.34,
      robotHz: 72,
      bandpassLowHz: 180,
      bandpassHighHz: 3600,
      echoMix: 0.22,
      echoMs: 300,
      echoFeedback: 0.34,
      reverbMix: 0.18,
      reverbSec: 1.2,
      chorusMix: 0.28,
      chorusCents: 20,
      pitchShift: 2,
      bodyShift: -0.18,
    }),
  },
  {
    id: "old-radio-grandpa",
    name: "옛날 라디오 할아버지",
    nameEn: "Old Radio Grandpa",
    description: "느려지고 낮아진 목소리에 따뜻한 몸통 울림과 라디오 필터를 더했어요.",
    descriptionEn: "A slower, lower voice with warm body resonance and an old-radio filter.",
    icon: "cave",
    accentCode: "cave",
    params: recipeParams("cave", {
      rate: 0.8,
      echoMix: 0.08,
      echoMs: 180,
      echoFeedback: 0.15,
      highpassHz: 140,
      lowpassHz: 2800,
      drive: 1.5,
      bodyShift: -0.45,
    }),
  },
  {
    id: "underwater-phone",
    name: "수중 전화기",
    nameEn: "Underwater Phone",
    description: "로우패스로 먹먹하게 만든 뒤 긴 에코와 리버브로 물속 울림을 흉내 내요.",
    descriptionEn: "Muffled with a low-pass filter, then stretched with echo and reverb like sound under water.",
    icon: "bathroom",
    accentCode: "bathroom",
    params: recipeParams("bathroom", {
      rate: 0.95,
      lowpassHz: 900,
      reverbMix: 0.22,
      reverbSec: 1.6,
      echoMix: 0.32,
      echoMs: 260,
      echoFeedback: 0.4,
      bodyShift: -0.15,
    }),
  },
  {
    id: "robot-choir",
    name: "로봇 합창단",
    nameEn: "Robot Choir",
    description: "느린 로봇 떨림 위에 세 겹 합창과 긴 리버브를 얹은 기계 성가대예요.",
    descriptionEn: "A slow robot pulse layered with three-voice chorus and a long hall reverb.",
    icon: "chorus",
    accentCode: "chorus",
    params: recipeParams("chorus", {
      rate: 0.98,
      robotMix: 0.5,
      robotHz: 38,
      bandpassLowHz: 180,
      bandpassHighHz: 4200,
      chorusMix: 0.5,
      chorusCents: 22,
      reverbMix: 0.25,
      reverbSec: 1.8,
    }),
  },
  {
    id: "forest-fairy",
    name: "숲속 요정",
    nameEn: "Forest Fairy",
    description: "높고 가벼운 목소리에 합창과 긴 리버브를 더해 반짝이는 느낌을 만들어요.",
    descriptionEn: "A higher, lighter voice with chorus and long reverb for a sparkling forest feel.",
    icon: "space",
    accentCode: "space",
    params: recipeParams("space", {
      rate: 1.3,
      chorusMix: 0.35,
      chorusCents: 14,
      reverbMix: 0.3,
      reverbSec: 2.2,
      highpassHz: 420,
      lowpassHz: 7000,
      pitchShift: 1.5,
    }),
  },
  {
    id: "space-station",
    name: "우주 정거장",
    nameEn: "Space Station",
    description: "낮게 깔린 피치와 긴 에코, 넓은 리버브로 무전기 너머 우주를 떠다녀요.",
    descriptionEn: "A slightly lowered pitch, long feedback echo and wide reverb float through space.",
    icon: "space",
    accentCode: "space",
    params: recipeParams("space", {
      rate: 1,
      robotMix: 0.22,
      robotHz: 58,
      bandpassLowHz: 140,
      bandpassHighHz: 5000,
      echoMix: 0.28,
      echoMs: 420,
      echoFeedback: 0.45,
      reverbMix: 0.38,
      reverbSec: 2.6,
      pitchShift: -1,
    }),
  },
  {
    id: "alley-loudspeaker",
    name: "골목길 확성기",
    nameEn: "Alley Loudspeaker",
    description: "찢어질 듯한 드라이브와 짧은 메아리로 골목 확성기 소리를 만들어요.",
    descriptionEn: "Gritty drive and a quick slap echo recreate a street-corner loudspeaker.",
    icon: "whisper",
    accentCode: "whisper",
    params: recipeParams("whisper", {
      rate: 1,
      highpassHz: 520,
      lowpassHz: 2900,
      drive: 2.3,
      echoMix: 0.26,
      echoMs: 140,
      echoFeedback: 0.3,
      chorusMix: 0.12,
      chorusCents: 10,
      pitchShift: 0.5,
    }),
  },
];

export function recipeName(recipe: Recipe, language: Language = "ko"): string {
  return language === "en" ? recipe.nameEn : recipe.name;
}

export function recipeDescription(recipe: Recipe, language: Language = "ko"): string {
  return language === "en" ? recipe.descriptionEn : recipe.description;
}

export function isValidRecipeId(id: string): boolean {
  return RECIPES.some((recipe) => recipe.id === id);
}

export { isPresetId, DEFAULT_EFFECT_PARAMS };
