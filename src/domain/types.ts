export type PresetId =
  | "chipmunk"
  | "giant"
  | "robot"
  | "cave"
  | "phone"
  | "space"
  | "bathroom"
  | "chorus"
  | "whisper";

export type EffectParams = {
  rate: number;
  robotMix: number;
  robotHz: number;
  echoMix: number;
  echoMs: number;
  echoFeedback: number;
  highpassHz: number;
  lowpassHz: number;
  drive: number;
  volume: number;
  reverbMix: number;
  reverbSec: number;
  chorusMix: number;
  chorusCents: number;
  bandpassLowHz: number;
  bandpassHighHz: number;
};

export type ParamKey = keyof EffectParams;

export type Preset = {
  id: PresetId;
  label: string;
  description: string;
  icon: PresetId;
  accentVar: string;
  params: EffectParams;
  explanation: [string, string, string];
  chips: string[];
  tier: "core" | "extra";
};

export type Theme = "light" | "dark";

export type Settings = {
  maxRecordSec: 5 | 10;
  volume: number;
  reducedMotion: boolean;
  theme: Theme;
};

export type ClipSource = "mic" | "file";

export type PresetShareId = PresetId | "custom";

export type ClipState = {
  original: AudioBuffer | null;
  originalSource: ClipSource | null;
  originalName?: string;
  durationSec: number;
  presetId: PresetId | null;
  customParams: EffectParams | null;
  result: AudioBuffer | null;
  resultParams: EffectParams | null;
  processing: boolean;
  warnings: string[];
};

export type DuoLineEffect =
  | { kind: "original" }
  | { kind: "preset"; presetId: PresetId }
  | { kind: "custom"; params: EffectParams };

export type DuoLine = {
  original: AudioBuffer | null;
  source: ClipSource | null;
  name?: string;
  effect: DuoLineEffect;
  warnings: string[];
};

export type DuoState = {
  lineA: DuoLine;
  lineB: DuoLine;
  result: AudioBuffer | null;
  resultInfo: {
    rawDurationSec: number;
    durationSec: number;
    trimmed: boolean;
    aLabel: string;
    bLabel: string;
  } | null;
  processing: boolean;
};

export type PreparedClip = {
  buffer: AudioBuffer;
  warnings: string[];
  trimmed: boolean;
  originalDurationSec: number;
  silenceRatio: number;
};
