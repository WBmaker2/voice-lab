import { cloneParams } from "./params";
import { getPreset, isPresetId, presetLabel } from "./presets";
import type { Mission } from "./missions";
import type { PresetId } from "./types";

export const CUSTOM_MISSION_PREFIX = "m1.";
export const CUSTOM_MISSION_LIMITS = { title: 50, goal: 160, question: 120 } as const;

export type CustomMissionInput = {
  title: string;
  goal: string;
  question: string;
  presetId: PresetId;
};

function cleanText(value: string, max: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(code: string): Uint8Array | null {
  try {
    const padded = code.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((code.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export function encodeCustomMission(input: CustomMissionInput): string | null {
  const title = cleanText(input.title, CUSTOM_MISSION_LIMITS.title);
  const goal = cleanText(input.goal, CUSTOM_MISSION_LIMITS.goal);
  const question = cleanText(input.question, CUSTOM_MISSION_LIMITS.question);
  if (!title || !goal || !question) return null;
  if (!isPresetId(input.presetId)) return null;
  try {
    const payload = JSON.stringify([1, title, goal, question, input.presetId]);
    const bytes = new TextEncoder().encode(payload);
    const code = `${CUSTOM_MISSION_PREFIX}${toBase64Url(bytes)}`;
    return code.length <= 2400 ? code : null;
  } catch {
    return null;
  }
}

export function decodeCustomMission(raw: string | null | undefined): CustomMissionInput | null {
  if (!raw || typeof raw !== "string") return null;
  const code = raw.trim();
  if (!code.startsWith(CUSTOM_MISSION_PREFIX) || code.length > 2400) return null;
  const bytes = fromBase64Url(code.slice(CUSTOM_MISSION_PREFIX.length));
  if (!bytes) return null;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(parsed) || parsed.length !== 5 || parsed[0] !== 1) return null;
    const [, titleRaw, goalRaw, questionRaw, presetRaw] = parsed;
    if (typeof titleRaw !== "string" || typeof goalRaw !== "string" || typeof questionRaw !== "string") return null;
    if (typeof presetRaw !== "string" || !isPresetId(presetRaw)) return null;
    const title = cleanText(titleRaw, CUSTOM_MISSION_LIMITS.title);
    const goal = cleanText(goalRaw, CUSTOM_MISSION_LIMITS.goal);
    const question = cleanText(questionRaw, CUSTOM_MISSION_LIMITS.question);
    if (!title || !goal || !question) return null;
    return { title, goal, question, presetId: presetRaw };
  } catch {
    return null;
  }
}

/** Extract `?m=` from hashes like `#/missions?m=m1.xxx`. */
export function readMissionCodeFromHash(hash: string): string | null {
  const raw = String(hash ?? "");
  const queryStart = raw.indexOf("?");
  if (queryStart < 0) return null;
  const query = raw.slice(queryStart + 1);
  for (const pair of query.split("&")) {
    const [key, value] = pair.split("=");
    if (key === "m" && value) {
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

export function missionShareHash(code: string): string {
  return `#/missions?m=${encodeURIComponent(code)}`;
}

/** Adapt a custom mission definition to the standard Mission shape used by views. */
export function buildCustomMission(input: CustomMissionInput): Mission {
  const preset = getPreset(input.presetId);
  const presetKo = presetLabel(preset, "ko");
  const presetEn = presetLabel(preset, "en");
  return {
    id: "custom",
    title: input.title,
    titleEn: input.title,
    goal: input.goal,
    goalEn: input.goal,
    steps: [
      "목소리를 녹음하거나 오디오 파일을 불러와요.",
      `아래 버튼으로 ‘${presetKo}’ 시작 설정을 실험실에서 열어요.`,
      "슬라이더를 조금씩 바꾸며 파형과 소리의 변화를 관찰해요.",
      "관찰한 내용을 노트에 적고, 왜 그렇게 변했는지 설명해요.",
    ],
    stepsEn: [
      "Record a voice or load an audio file.",
      `Open the “${presetEn}” starting recipe in the Lab using the button below.`,
      "Change one slider at a time and observe the waveform and sound.",
      "Write your observations in the note and explain why it changed.",
    ],
    question: input.question,
    questionEn: input.question,
    labLabel: `${presetKo} 설정에서 시작하기`,
    labLabelEn: `Start from the ${presetEn} settings`,
    labParams: cloneParams(preset.params),
  };
}
