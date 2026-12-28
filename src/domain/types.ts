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
  /** Body/formant EQ: -1 = bigger & warmer voice, +1 = smaller & thinner voice, 0 = off. */
  bodyShift: number;
  /** Pitch shift in semitones (-5..+5), independent of duration. 0 = off. */
  pitchShift: number;
};

export type ParamKey = keyof EffectParams;

export type Preset = {
  id: PresetId;
  label: string;
  labelEn: string;
  description: string;
  descriptionEn: string;
  icon: PresetId;
  accentVar: string;
  params: EffectParams;
  explanation: [string, string, string];
  explanationEn: [string, string, string];
  chips: string[];
  chipsEn: string[];
  tier: "core" | "extra";
};

export type Theme = "light" | "dark";

export type Language = "ko" | "en";

export type Settings = {
  maxRecordSec: 5 | 10;
  volume: number;
  reducedMotion: boolean;
  theme: Theme;
  /** Match the perceived loudness of rendered effects (active RMS, default on). */
  autoLevel: boolean;
  /** Quiet lab: hide/disable playback and rely on waveforms, spectrograms and numbers. */
  visualOnly: boolean;
  /** Experimental stereo rendering for result-screen effects. Default off (mono). */
  stereo: boolean;
  language: Language;
  /** Ask for a pitch/length prediction before transforming. Default off. */
  predictionMode: boolean;
  /** Simplified UI: four core presets, bigger buttons and minimal copy. Default off. */
  easyMode: boolean;
  /** Opt-in on-device project locker (IndexedDB). Default off. */
  saveProjects: boolean;
};

export type SavedPreset = {
  name: string;
  params: EffectParams;
};

export type ClipSource = "mic" | "file";

export type PresetShareId = PresetId | "custom";

export type ClipState = {
  original: AudioBuffer | null;
  /** Untrimmed prepared clip kept in memory so trimming can be undone. */
  fullOriginal: AudioBuffer | null;
  trimStartSec: number;
  trimEndSec: number;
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

export type ComparisonPin = {
  id: string;
  label: string;
  accentCode: string;
  params: EffectParams;
  buffer: AudioBuffer;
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

export type PredictionPitch = "higher" | "lower" | "same";
export type PredictionLength = "shorter" | "longer" | "same";

export type PredictionInput = {
  pitch: PredictionPitch;
  length: PredictionLength;
};

export type PredictionRecord = {
  label: string;
  labelEn: string;
  guess: PredictionInput;
  actual: PredictionInput;
  pitchCorrect: boolean;
  lengthCorrect: boolean;
  rate: number;
};

export type StoryAmbience = "none" | "rain" | "wind" | "fire";

export type StorySlot = {
  id: string;
  original: AudioBuffer | null;
  source: ClipSource | null;
  name?: string;
  effect: DuoLineEffect;
  subtitle: string;
  warnings: string[];
};

export type StorySlotTiming = {
  index: number;
  startSec: number;
  endSec: number;
  subtitle: string;
};

export type StoryState = {
  title: string;
  gapMs: number;
  ambience: StoryAmbience;
  slots: StorySlot[];
  result: AudioBuffer | null;
  resultInfo: {
    durationSec: number;
    rawDurationSec: number;
    trimmed: boolean;
    timings: StorySlotTiming[];
  } | null;
  processing: boolean;
};

export type SavedProjectMeta = {
  id: string;
  name: string;
  savedAt: number;
  durationSec: number;
  sampleRate: number;
  channels: number;
  originalSource: ClipSource;
  originalName?: string;
  presetId: PresetId | null;
  resultParams: EffectParams | null;
  title?: string;
};
