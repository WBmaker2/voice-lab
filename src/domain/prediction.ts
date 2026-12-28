import type {
  EffectParams,
  Language,
  PredictionInput,
  PredictionLength,
  PredictionPitch,
  PredictionRecord,
} from "./types";

export const PREDICTION_PITCH_OPTIONS: readonly PredictionPitch[] = ["higher", "lower", "same"];
export const PREDICTION_LENGTH_OPTIONS: readonly PredictionLength[] = ["shorter", "longer", "same"];

export function predictionPitchLabel(value: PredictionPitch, language: Language = "ko"): string {
  const labels: Record<PredictionPitch, string> = { higher: "높아짐", lower: "낮아짐", same: "그대로" };
  const labelsEn: Record<PredictionPitch, string> = { higher: "Higher", lower: "Lower", same: "About the same" };
  return language === "en" ? labelsEn[value] : labels[value];
}

export function predictionLengthLabel(value: PredictionLength, language: Language = "ko"): string {
  const labels: Record<PredictionLength, string> = { shorter: "짧아짐", longer: "길어짐", same: "그대로" };
  const labelsEn: Record<PredictionLength, string> = { shorter: "Shorter", longer: "Longer", same: "About the same" };
  return language === "en" ? labelsEn[value] : labels[value];
}

/** Predicted pitch direction from the effective pitch factor (rate × pitchShift). */
export function actualPitchDirection(params: Partial<EffectParams>): PredictionPitch {
  const rate = Number.isFinite(params.rate) && params.rate && params.rate > 0 ? params.rate : 1;
  const pitchShift = Number.isFinite(params.pitchShift) ? params.pitchShift ?? 0 : 0;
  const factor = rate * Math.pow(2, pitchShift / 12);
  if (factor > 1.03) return "higher";
  if (factor < 0.97) return "lower";
  return "same";
}

/** Predicted length direction from the rendered vs original duration. */
export function actualLengthDirection(originalSec: number, resultSec: number): PredictionLength {
  const diff = resultSec - originalSec;
  if (diff < -0.05) return "shorter";
  if (diff > 0.05) return "longer";
  return "same";
}

export function evaluatePrediction(input: {
  params: Partial<EffectParams>;
  originalDurationSec: number;
  resultDurationSec: number;
  guess: PredictionInput;
  label: string;
  labelEn: string;
}): PredictionRecord {
  const actualPitch = actualPitchDirection(input.params);
  const actualLength = actualLengthDirection(input.originalDurationSec, input.resultDurationSec);
  return {
    label: input.label,
    labelEn: input.labelEn,
    guess: { ...input.guess },
    actual: { pitch: actualPitch, length: actualLength },
    pitchCorrect: input.guess.pitch === actualPitch,
    lengthCorrect: input.guess.length === actualLength,
    rate: Number(input.params.rate ?? 1),
  };
}

/** One-line summary used in mission notes, printouts and PNG cards. */
export function summarizePrediction(record: PredictionRecord, language: Language = "ko"): string {
  const en = language === "en";
  const name = en ? record.labelEn : record.label;
  const guessPitch = predictionPitchLabel(record.guess.pitch, language).toLowerCase();
  const actualPitch = predictionPitchLabel(record.actual.pitch, language).toLowerCase();
  const guessLength = predictionLengthLabel(record.guess.length, language).toLowerCase();
  const actualLength = predictionLengthLabel(record.actual.length, language).toLowerCase();
  if (en) {
    return `Prediction (${name}): pitch ${guessPitch} → actually ${actualPitch} (${record.pitchCorrect ? "matched" : "different"}); length ${guessLength} → actually ${actualLength} (${record.lengthCorrect ? "matched" : "different"}).`;
  }
  return `예측(${name}): 높이는 ‘${predictionPitchLabel(record.guess.pitch)}’ → 실제 ‘${predictionPitchLabel(record.actual.pitch)}’(${record.pitchCorrect ? "맞음" : "달랐음"}), 길이는 ‘${predictionLengthLabel(record.guess.length)}’ → 실제 ‘${predictionLengthLabel(record.actual.length)}’(${record.lengthCorrect ? "맞음" : "달랐음"}).`;
}
