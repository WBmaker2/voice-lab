import { startNewRecordingFlow, requestMainFileImport } from "../app/actions";
import { SETTINGS_CHANGED_EVENT } from "../app/events";
import { navigate } from "../app/router";
import { prefersReducedMotion, store } from "../app/store";
import { trimBuffer } from "../audio/buffer-utils";
import { MIN_CLIP_SEC } from "../audio/decode";
import { downloadBlob, downloadWav } from "../audio/download";
import { EFFECT_ERROR_MESSAGE, applyParams } from "../audio/effects";
import { player, type PlaybackState } from "../audio/player";
import {
  buildPngFilename,
  buildWavFilename,
  formatDuration,
  formatPlaybackTime,
  formatSeconds,
} from "../domain/format";
import { activeRmsDb } from "../domain/loudness";
import { cloneParams, describeCustomParams, describeParamChips } from "../domain/params";
import { computePeaks, peakOf } from "../domain/peaks";
import {
  PREDICTION_LENGTH_OPTIONS,
  PREDICTION_PITCH_OPTIONS,
  evaluatePrediction,
  predictionLengthLabel,
  predictionPitchLabel,
} from "../domain/prediction";
import {
  CORE_PRESETS,
  EASY_PRESET_IDS,
  EXTRA_PRESETS,
  PRESETS,
  getPreset,
  presetExplanation,
  presetLabel,
} from "../domain/presets";
import type { EffectParams, Language, PredictionInput, Preset, PresetId } from "../domain/types";
import { getLanguage, tr } from "../i18n";
import { escapeHtml, qs, qsa } from "./dom";
import { icon } from "./icons";
import { presetPickHtml } from "./preset-ui";
import { showToast } from "./toast";
import type { View } from "./view";
import { WaveformCanvas, type WaveLane } from "./waveform-view";
import { renderWaveformCardPng, type WaveformCardPalette } from "./waveform-export";
import type { SpectrogramView } from "./spectrogram-view";

type KindInfo = {
  code: string;
  label: string;
  preset: Preset | null;
  custom: boolean;
  hasResult: boolean;
};

type VizMode = "wave" | "spectrum";

const MAX_PINS = 2;

function currentKind(): KindInfo {
  const clip = store.clip;
  const language = getLanguage();
  if (clip.result && clip.resultParams) {
    if (clip.presetId) {
      const preset = getPreset(clip.presetId);
      return { code: preset.id, label: presetLabel(preset, language), preset, custom: false, hasResult: true };
    }
    return {
      code: "custom",
      label: language === "en" ? "Lab recipe" : "실험실 설정",
      preset: null,
      custom: true,
      hasResult: true,
    };
  }
  return {
    code: "custom",
    label: language === "en" ? "Transformed" : "변신",
    preset: null,
    custom: false,
    hasResult: false,
  };
}

function activeExplanation(info: KindInfo): { lines: [string, string, string]; chips: string[] } | null {
  const params = store.clip.resultParams;
  if (!params) return null;
  const language = getLanguage();
  if (info.preset) {
    return {
      lines: presetExplanation(info.preset, language),
      chips: describeParamChips(params, language),
    };
  }
  return {
    lines: describeCustomParams(params, language),
    chips: describeParamChips(params, language),
  };
}

function buildWaveSummary(
  originalDuration: number,
  resultDuration: number,
  params: EffectParams,
  language: Language = "ko",
): string {
  const diff = resultDuration - originalDuration;
  const parts: string[] = [];
  if (language === "en") {
    if (diff < -0.05) parts.push(`Length is ${Math.abs(diff).toFixed(1)}s shorter`);
    else if (diff > 0.05) parts.push(`Length is ${diff.toFixed(1)}s longer (including the echo/reverb tail)`);
    else parts.push("Length is about the same as the original");
    if (params.rate > 1.03) parts.push("Faster playback makes the waveform denser");
    else if (params.rate < 0.97) parts.push("Slower playback stretches the waveform");
    if (params.robotMix > 0.05) parts.push("Amplitude wobbles regularly");
    if (params.chorusMix > 0.05) parts.push("Overlapping voices make the waveform thicker");
    if (params.echoMix > 0.05 || params.reverbMix > 0.05) parts.push("A resonant tail trails at the end");
    if (params.drive > 0) parts.push("Distortion rounds the peaks");
    return `${parts.join(". ")}.`;
  }
  if (diff < -0.05) parts.push(`길이가 ${Math.abs(diff).toFixed(1)}초 짧아졌어요`);
  else if (diff > 0.05) parts.push(`길이가 ${diff.toFixed(1)}초 길어졌어요(울림 꼬리 포함)`);
  else parts.push("길이는 원본과 거의 같아요");
  if (params.rate > 1.03) parts.push("빠르게 재생해 파형이 촘촘해졌어요");
  else if (params.rate < 0.97) parts.push("느리게 재생해 파형이 길게 늘어났어요");
  if (params.robotMix > 0.05) parts.push("진폭이 규칙적으로 떨려요");
  if (params.chorusMix > 0.05) parts.push("겹친 성부만큼 파형이 두툼해져요");
  if (params.echoMix > 0.05 || params.reverbMix > 0.05) parts.push("뒤쪽에 울림 꼬리가 이어져요");
  if (params.drive > 0) parts.push("왜곡으로 봉우리가 다듬어져요");
  return `${parts.join(". ")}.`;
}

function sourceLabel(): string {
  if (store.clip.originalSource === "file") return tr("파일에서 불러옴", "Loaded from file");
  return tr("마이크로 녹음", "Recorded with mic");
}

function playbackDescription(state: PlaybackState): string {
  const en = getLanguage() === "en";
  if (!state.playing) return tr("아직 재생하지 않았어요", "Not playing yet");
  if (state.kind === "original") return tr("재생 중: 원본", "Playing: Original");
  if (state.kind === "result") return tr("재생 중: 변신", "Playing: Transformed");
  if (state.kind === "pin") return en ? `Playing: ${state.label}` : `재생 중: ${state.label}`;
  if (state.kind === "sequence") {
    if (state.phase === "original") return tr("연속 듣기 · 원본 재생 중", "A→B listen · playing original");
    if (state.phase === "gap") return tr("연속 듣기 · 잠시 후 변신이 재생돼요", "A→B listen · transformed starts in a moment");
    return tr("연속 듣기 · 변신 재생 중", "A→B listen · playing transformed");
  }
  return tr("재생 중", "Playing");
}

function dbLabel(db: number): string {
  return Number.isFinite(db) ? `${db.toFixed(1)} dBFS` : tr("무음", "silence");
}

function sparklineSvg(buffer: AudioBuffer): string {
  const peaks = computePeaks(buffer, 48);
  const width = 168;
  const height = 34;
  const mid = height / 2;
  const step = width / peaks.min.length;
  const rects: string[] = [];
  for (let i = 0; i < peaks.min.length; i += 1) {
    const top = mid + peaks.min[i] * (mid - 2);
    const bottom = mid + peaks.max[i] * (mid - 2);
    const h = Math.max(1.5, bottom - top);
    rects.push(
      `<rect x="${(i * step + step * 0.15).toFixed(2)}" y="${top.toFixed(2)}" width="${Math.max(1, step * 0.7).toFixed(2)}" height="${h.toFixed(2)}" rx="0.8"/>`,
    );
  }
  return `<svg class="pin-spark" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="currentColor" preserveAspectRatio="none" aria-hidden="true" focusable="false">${rects.join("")}</svg>`;
}

function emptyResultView(): View {
  const el = document.createElement("div");
  el.className = "view result-view";
  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} ${tr("홈으로", "Home")}</a>
      <span class="step-tag">STEP 02 · RESULT</span>
    </div>
    <section class="empty-console" aria-labelledby="empty-title">
      <span class="empty-console__icon">${icon("mic", 36)}</span>
      <p class="eyebrow">NO VOICE YET</p>
      <h1 id="empty-title">${tr("아직 준비된 목소리가 없어요", "No voice is ready yet")}</h1>
      <p>${tr(
        "녹음하거나 오디오 파일을 불러오면 여기에서 프리셋을 골라 변신할 수 있어요. 클립은 새로고침하면 사라져요.",
        "Record or load an audio file, then choose a preset here to transform it. Clips disappear when you refresh.",
      )}</p>
      <div class="empty-console__actions">
        <button type="button" class="btn btn--primary btn--hero btn-pulse" id="empty-start">${icon("mic", 20)} ${tr("녹음 시작", "Start recording")}</button>
        <button type="button" class="btn btn--secondary" id="empty-upload">${icon("upload", 18)} ${tr("오디오 파일 불러오기", "Load an audio file")}</button>
        <a class="btn btn--ghost" href="#/home">${tr("홈으로", "Home")}</a>
      </div>
    </section>
  `;
  qs<HTMLButtonElement>(el, "#empty-start").addEventListener("click", () => void startNewRecordingFlow());
  qs<HTMLButtonElement>(el, "#empty-upload").addEventListener("click", requestMainFileImport);
  return { el, destroy() {} };
}

export function renderResultView(): View {
  if (!store.clip.original) return emptyResultView();

  const el = document.createElement("div");
  el.className = "view result-view";
  let destroyed = false;
  let busy = false;
  let operationToken = 0;
  let playingStatusText = "";
  let activePinId: string | null = null;
  let pinRenameId: string | null = null;
  let vizMode: VizMode = "wave";
  let spectrumView: SpectrogramView | null = null;
  let spectrumToken = 0;
  const language = getLanguage();
  const en = language === "en";
  const easy = store.settings.easyMode;
  const quickPresetList = easy ? PRESETS.filter((preset) => EASY_PRESET_IDS.includes(preset.id)) : PRESETS;
  const pickerCore = easy ? CORE_PRESETS.filter((preset) => EASY_PRESET_IDS.includes(preset.id)) : CORE_PRESETS;
  const pickerExtra = easy ? [] : EXTRA_PRESETS;

  el.innerHTML = `
    <div class="page-top">
      <button type="button" class="crumb crumb--button" id="result-new-record">${icon("arrow-left", 16)} ${tr("새로 녹음", "New recording")}</button>
      <span class="step-tag">STEP 02 · RESULT</span>
    </div>

    <header class="result-head">
      <div class="result-head__copy">
        <p class="eyebrow">VOICE TRANSFORM RESULT</p>
        <h1 id="result-title" class="result-title">${tr("어떤 목소리로 바꿔 볼까요?", "Which voice shall we try?")}</h1>
        <p class="result-meta">
          <span class="meta-chip">${icon(store.clip.originalSource === "file" ? "folder" : "mic", 14)} ${sourceLabel()}</span>
          <span class="meta-chip" id="meta-original-duration">${tr("원본", "Original")} ${formatSeconds(store.clip.durationSec)}</span>
          <span class="meta-chip meta-chip--muted" data-clip-name-wrap></span>
        </p>
      </div>
      <div class="result-head__actions">
        <a class="btn btn--ghost btn--small" href="#/lab">${icon("flask", 16)} ${tr("실험실", "Lab")}</a>
        <a class="btn btn--ghost btn--small" href="#/help">${icon("help", 16)} ${tr("소리 원리", "Sound guide")}</a>
      </div>
    </header>

    <div class="notice-stack" id="result-warnings"></div>
    <p class="visually-hidden" id="result-announce" role="status" aria-live="polite" aria-atomic="true"></p>

    <section class="prediction-result panel" id="prediction-result" hidden aria-labelledby="prediction-result-title"></section>

    <div class="quick-presets" id="quick-presets" aria-label="${tr("빠른 프리셋 전환", "Quick preset switch")}" hidden>
      <span class="quick-presets__label">${tr("빠른 변신", "Quick switch")}</span>
      <div class="quick-presets__scroll">
        ${quickPresetList.map(
          (preset) =>
            `<button type="button" class="quick-preset" data-quick-preset="${preset.id}" data-preset="${preset.id}" aria-pressed="false">${icon(preset.icon, 15)}<span>${escapeHtml(presetLabel(preset, language))}</span></button>`,
        ).join("")}
      </div>
    </div>

    <div class="result-layout" id="result-layout" data-has-result="false">
      <div class="result-main">
        <section class="panel wave-panel" aria-labelledby="wave-title">
          <header class="panel-head panel-head--wrap">
            <div>
              <p class="eyebrow">VISUAL COMPARE</p>
              <h2 id="wave-title" class="panel-title">${tr("파형·주파수 비교", "Waveform & frequency compare")}</h2>
            </div>
            <div class="viz-controls">
              <div class="viz-toggle" role="group" aria-label="${tr("시각화 보기", "Visualisation")}">
                <button type="button" class="viz-btn is-active" id="viz-wave" aria-pressed="true">${tr("파형", "Waveform")}</button>
                <button type="button" class="viz-btn" id="viz-spectrum" aria-pressed="false">${tr("주파수 지도", "Frequency map")}</button>
              </div>
              <div class="wave-legend" id="wave-legend" aria-hidden="true">
                <span class="wave-legend__item wave-legend__item--original"><i></i><span id="legend-original">${tr("원본", "Original")} 0:00.0</span></span>
                <span class="wave-legend__item wave-legend__item--result"><i></i><span id="legend-result">${tr("변신 대기 중", "Waiting for preset")}</span></span>
              </div>
            </div>
          </header>
          <div class="wave-canvas-wrap" id="wave-wrap">
            <canvas id="wave-canvas" class="wave-canvas" data-accent="custom"></canvas>
          </div>
          <div class="spectrogram-wrap" id="spectrum-wrap" hidden>
            <canvas id="spectrum-canvas" class="spectrogram-canvas" data-accent="custom" role="img"></canvas>
            <p class="spectrogram-status" id="spectrogram-status" role="status" aria-live="polite" hidden></p>
          </div>
          <p class="wave-summary" id="wave-summary"></p>
          <p class="wave-summary spectrum-summary" id="spectrum-summary" hidden></p>

          <details class="trim-panel" id="trim-panel">
            <summary>
              <span class="trim-summary__title">${icon("scissors", 16)} ${tr("클립 다듬기", "Trim clip")} <small>${tr("선택", "optional")}</small></span>
              <span class="trim-current" id="trim-current">${tr("전체 사용 중", "Using full clip")}</span>
            </summary>
            <div class="trim-body">
              <p class="field-hint">${tr(
                "앞뒤를 잘라 원하는 부분만 남겨요. 최소 0.2초가 필요하고, 트림하면 변신 결과와 비교 핀을 비워요. 원본으로 되돌릴 수 있어요.",
                "Cut the start and end to keep only the part you want. At least 0.2 seconds is required. Trimming clears the result and compare pins, and can be undone.",
              )}</p>
              <div class="trim-grid">
                <label class="trim-field" for="trim-start">
                  <span>${tr("시작", "Start")} <output id="trim-start-out">0.0s</output></span>
                  <input type="range" id="trim-start" class="range-input" min="0" max="1" step="0.05" value="0" />
                </label>
                <label class="trim-field" for="trim-end">
                  <span>${tr("끝", "End")} <output id="trim-end-out">0.0s</output></span>
                  <input type="range" id="trim-end" class="range-input" min="0" max="1" step="0.05" value="1" />
                </label>
              </div>
              <div class="trim-actions">
                <button type="button" class="btn btn--primary btn--small" id="trim-apply">${icon("scissors", 16)} ${tr("이 구간만 사용", "Use this range")}</button>
                <button type="button" class="btn btn--ghost btn--small" id="trim-reset" hidden>${icon("reset", 16)} ${tr("트림 되돌리기", "Undo trim")}</button>
              </div>
            </div>
          </details>
        </section>

        <section class="panel ab-panel" aria-labelledby="ab-title">
          <header class="panel-head panel-head--wrap">
            <div>
              <p class="eyebrow">LISTEN &amp; COMPARE</p>
              <h2 id="ab-title" class="panel-title">${tr("원본과 변신 듣기", "Listen to original & transformed")}</h2>
            </div>
            <p class="play-status" id="play-status" role="status" aria-live="polite" aria-atomic="true">
              <span class="led" aria-hidden="true"></span><span id="play-status-text">${tr("아직 재생하지 않았어요", "Not playing yet")}</span>
            </p>
          </header>
          <p class="visual-only-note" role="note">${icon("headphones", 17)} <span>${tr(
            "시각 비교 모드가 켜져 있어 소리를 재생하지 않아요. 파형·주파수 지도·수치·원리 카드로 비교하고, WAV 저장은 그대로 할 수 있어요.",
            "Visual-only mode is on, so no sound is played. Compare with the waveform, frequency map, numbers and explanation; saving WAV still works.",
          )}</span></p>
          <div class="transport">
            <button type="button" class="btn transport-btn" id="play-original" aria-pressed="false">
              ${icon("play", 18)}<span>${tr("원본 듣기", "Play original")}</span>
            </button>
            <button type="button" class="btn btn--primary transport-btn" id="play-result" aria-pressed="false" disabled>
              ${icon("play", 18)}<span>${tr("결과 듣기", "Play result")}</span>
            </button>
            <button type="button" class="btn transport-btn transport-btn--wide" id="play-sequence" aria-pressed="false" disabled>
              ${icon("play", 18)}<span>${tr("연속으로 듣기", "Play in sequence")}<small>${tr("원본 → 1.5초 → 변신", "Original → 1.5s → Transformed")}</small></span>
            </button>
          </div>
          <div class="transport-progress">
            <progress id="play-progress" max="1" value="0" aria-label="${tr("재생 진행률", "Playback progress")}"></progress>
            <span id="play-time" class="transport-time" aria-hidden="true">0:00 / 0:00</span>
          </div>
          <p class="ab-hint">${tr(
            "자동으로 재생하지 않아요. 버튼을 누르면 바로 들려요. 재생 중 다른 버튼을 누르면 지금 소리는 즉시 멈춰요.",
            "Nothing plays automatically. Press a button to listen. Pressing another button stops the current sound immediately.",
          )}</p>
        </section>

        <section class="panel pins-panel" id="pins-panel" aria-labelledby="pins-title">
          <header class="panel-head panel-head--wrap">
            <div>
              <p class="eyebrow">COMPARE PINS</p>
              <h2 id="pins-title" class="panel-title">${tr("비교 핀", "Compare pins")} <span class="pins-count" id="pins-count">0/2</span></h2>
            </div>
            <button type="button" class="btn btn--secondary btn--small" id="pin-add" disabled>${icon("pin", 16)} ${tr("현재 결과 고정", "Pin current result")}</button>
          </header>
          <p class="pins-hint">${tr(
            "마음에 드는 결과를 최대 2개까지 고정해 원본과 번갈아 들어 보세요. 길이와 음량도 나란히 비교할 수 있어요.",
            "Pin up to two results you like and switch between them and the original. Compare length and loudness side by side.",
          )}</p>
          <div class="pins-list" id="pins-list"></div>
        </section>

        <section class="panel principle-panel" id="principle-panel" aria-labelledby="principle-title"></section>
      </div>

      <aside class="result-side">
        <section class="panel picker-panel" id="picker-panel" aria-labelledby="picker-title">
          <header class="panel-head panel-head--stack">
            <div>
              <p class="eyebrow">PRESETS</p>
              <h2 id="picker-title" class="panel-title">${tr("어떤 목소리로 바꿀까요?", "Which voice shall we try?")}</h2>
            </div>
            <p class="picker-note">${tr(
              "카드를 누르면 이 기기에서 바로 변신해요. 결과는 자동 재생되지 않아요.",
              "Press a card to transform on this device. Results never play automatically.",
            )}</p>
          </header>
          <div class="preset-picker" id="preset-picker" aria-busy="false">
            <p class="picker-group-label">${tr("기본 변신", "Core effects")}</p>
            <div class="preset-picker__grid">
              ${pickerCore.map((preset) => presetPickHtml(preset, false)).join("")}
            </div>
            ${
              pickerExtra.length > 0
                ? `<p class="picker-group-label">${tr("더 많은 변신", "More effects")}</p>
            <div class="preset-picker__grid">
              ${pickerExtra.map((preset) => presetPickHtml(preset, false)).join("")}
            </div>`
                : ""
            }
          </div>
          <p class="processing-line picker-processing" id="picker-processing" hidden>
            <span class="spinner" aria-hidden="true"></span> ${tr("목소리를 변신하고 있어요…", "Transforming your voice…")}
          </p>
        </section>

        <section class="panel side-note" aria-labelledby="side-title">
          <h2 id="side-title" class="panel-title panel-title--small">${icon("shield", 18)} ${tr("이 기기 안에서만", "On this device only")}</h2>
          <p>${tr(
            "변신 결과는 메모리에만 있어요. WAV 내려받기를 누를 때만 파일이 만들어지고, 서버로는 아무것도 보내지 않아요.",
            "Results live in memory only. A file is created only when you press Download WAV, and nothing is uploaded.",
          )}</p>
        </section>
      </aside>
    </div>

    <section class="result-actions" aria-label="${tr("저장과 다음 작업", "Save and next steps")}">
      <div class="result-actions__primary">
        <button type="button" class="btn btn--primary btn--hero" id="download-wav" disabled>
          ${icon("download", 21)}<span>${tr("WAV 내려받기", "Download WAV")}</span>
        </button>
        <button type="button" class="btn btn--secondary" id="download-png" disabled>
          ${icon("image", 19)}<span>${tr("파형 카드 PNG 저장", "Save waveform card PNG")}</span>
        </button>
      </div>
      <div class="result-actions__secondary">
        <button type="button" class="btn btn--ghost" id="try-another" disabled>${icon("reset", 17)} ${tr("다른 효과 적용", "Try another effect")}</button>
        <button type="button" class="btn btn--ghost" id="tune-in-lab" disabled>${icon("flask", 17)} ${tr("실험실에서 더 조절하기", "Fine-tune in the Lab")}</button>
        <button type="button" class="btn btn--ghost" id="open-duo">${icon("chat", 17)} ${tr("대화 장면 만들기", "Make a dialogue scene")}</button>
      </div>
      <p class="field-hint result-actions__hint">${icon("lock", 14)} ${tr(
        "결과는 새로고침하면 사라져요. 내려받은 WAV·PNG 파일만 기기에 남아요.",
        "Results disappear on refresh. Only WAV/PNG files you download remain on the device.",
      )}</p>
    </section>

    <dialog id="prediction-dialog" class="dialog prediction-dialog" aria-labelledby="prediction-title"></dialog>
  `;

  // File name is rendered with textContent only.
  const clipName = store.clip.originalName;
  const clipNameWrap = el.querySelector<HTMLElement>("[data-clip-name-wrap]");
  if (clipNameWrap) {
    if (clipName && store.clip.originalSource === "file") {
      clipNameWrap.textContent = clipName;
      clipNameWrap.hidden = false;
    } else {
      clipNameWrap.hidden = true;
    }
  }

  // Warnings are plain text nodes inside styled notices.
  const warningsBox = qs<HTMLElement>(el, "#result-warnings");
  for (const warning of store.clip.warnings) {
    const item = document.createElement("p");
    item.className = "notice notice--warn";
    const iconSpan = document.createElement("span");
    iconSpan.className = "notice__icon";
    iconSpan.innerHTML = icon("info", 17);
    const textSpan = document.createElement("span");
    textSpan.textContent = warning;
    item.append(iconSpan, textSpan);
    warningsBox.append(item);
  }

  const titleEl = qs<HTMLElement>(el, "#result-title");
  const layoutEl = qs<HTMLElement>(el, "#result-layout");
  const metaOriginalDuration = qs<HTMLElement>(el, "#meta-original-duration");
  const canvas = qs<HTMLCanvasElement>(el, "#wave-canvas");
  const waveWrap = qs<HTMLElement>(el, "#wave-wrap");
  const waveSummary = qs<HTMLElement>(el, "#wave-summary");
  const legendOriginal = qs<HTMLElement>(el, "#legend-original");
  const legendResult = qs<HTMLElement>(el, "#legend-result");
  const waveLegend = qs<HTMLElement>(el, "#wave-legend");
  const vizWaveBtn = qs<HTMLButtonElement>(el, "#viz-wave");
  const vizSpectrumBtn = qs<HTMLButtonElement>(el, "#viz-spectrum");
  const spectrumWrap = qs<HTMLElement>(el, "#spectrum-wrap");
  const spectrumCanvas = qs<HTMLCanvasElement>(el, "#spectrum-canvas");
  const spectrumStatus = qs<HTMLElement>(el, "#spectrogram-status");
  const spectrumSummary = qs<HTMLElement>(el, "#spectrum-summary");
  const trimPanel = qs<HTMLDetailsElement>(el, "#trim-panel");
  const trimCurrent = qs<HTMLElement>(el, "#trim-current");
  const trimStart = qs<HTMLInputElement>(el, "#trim-start");
  const trimEnd = qs<HTMLInputElement>(el, "#trim-end");
  const trimStartOut = qs<HTMLOutputElement>(el, "#trim-start-out");
  const trimEndOut = qs<HTMLOutputElement>(el, "#trim-end-out");
  const trimApplyBtn = qs<HTMLButtonElement>(el, "#trim-apply");
  const trimResetBtn = qs<HTMLButtonElement>(el, "#trim-reset");
  const quickPresets = qs<HTMLElement>(el, "#quick-presets");
  const principlePanel = qs<HTMLElement>(el, "#principle-panel");
  const pickerPanel = qs<HTMLElement>(el, "#picker-panel");
  const picker = qs<HTMLElement>(el, "#preset-picker");
  const pickerProcessing = qs<HTMLElement>(el, "#picker-processing");
  const playStatus = qs<HTMLElement>(el, "#play-status");
  const playStatusText = qs<HTMLElement>(el, "#play-status-text");
  const playProgress = qs<HTMLProgressElement>(el, "#play-progress");
  const playTime = qs<HTMLElement>(el, "#play-time");
  const playOriginalBtn = qs<HTMLButtonElement>(el, "#play-original");
  const playResultBtn = qs<HTMLButtonElement>(el, "#play-result");
  const playSequenceBtn = qs<HTMLButtonElement>(el, "#play-sequence");
  const pinsList = qs<HTMLElement>(el, "#pins-list");
  const pinAddBtn = qs<HTMLButtonElement>(el, "#pin-add");
  const pinsCount = qs<HTMLElement>(el, "#pins-count");
  const downloadWavBtn = qs<HTMLButtonElement>(el, "#download-wav");
  const downloadPngBtn = qs<HTMLButtonElement>(el, "#download-png");
  const tryAnotherBtn = qs<HTMLButtonElement>(el, "#try-another");
  const tuneInLabBtn = qs<HTMLButtonElement>(el, "#tune-in-lab");
  const openDuoBtn = qs<HTMLButtonElement>(el, "#open-duo");
  const announceEl = qs<HTMLElement>(el, "#result-announce");
  const predictionResult = qs<HTMLElement>(el, "#prediction-result");
  const predictionDialog = qs<HTMLDialogElement>(el, "#prediction-dialog");
  const pickerButtons = qsa<HTMLButtonElement>(el, ".preset-pick[data-preset]");
  const quickButtons = qsa<HTMLButtonElement>(el, ".quick-preset[data-quick-preset]");
  const wavePanel = qs<HTMLElement>(el, ".wave-panel");

  const wave = new WaveformCanvas(canvas, {
    reducedMotion: () => prefersReducedMotion(store.settings),
    emptyLaneText: tr("프리셋을 고르면 여기에 나타나요", "Pick a preset to see it here"),
  });

  const setPickerPressed = (): void => {
    for (const button of [...pickerButtons, ...quickButtons]) {
      const selected = Boolean(store.clip.result) && store.clip.presetId === button.dataset.preset;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    }
  };

  const updateTrimReadouts = (): void => {
    const full = store.clip.fullOriginal ?? store.clip.original;
    if (!full) return;
    const start = Number(trimStart.value);
    const end = Number(trimEnd.value);
    trimStartOut.textContent = formatSeconds(start, language);
    trimEndOut.textContent = formatSeconds(end, language);
    const isTrimmed = start > 0.011 || end < full.duration - 0.011;
    trimCurrent.textContent = isTrimmed
      ? en
        ? `Using ${formatSeconds(Math.max(0, end - start), language)} of ${formatSeconds(full.duration, language)}`
        : `현재 ${formatSeconds(Math.max(0, end - start))} 사용 · 전체 ${formatSeconds(full.duration)}`
      : en
        ? `Using full clip (${formatSeconds(full.duration, language)})`
        : `전체 사용 중 (${formatSeconds(full.duration)})`;
    trimResetBtn.hidden = !(store.clip.trimStartSec > 0.011 || store.clip.trimEndSec < full.duration - 0.011);
  };

  const syncTrimUI = (): void => {
    const full = store.clip.fullOriginal ?? store.clip.original;
    if (!full) return;
    const max = Math.max(MIN_CLIP_SEC, full.duration);
    for (const input of [trimStart, trimEnd]) {
      input.min = "0";
      input.max = String(max);
      input.step = "0.05";
    }
    trimStart.value = String(store.clip.trimStartSec);
    trimEnd.value = String(store.clip.trimEndSec || full.duration);
    trimStartOut.textContent = formatSeconds(Number(trimStart.value), language);
    trimEndOut.textContent = formatSeconds(Number(trimEnd.value), language);
    const isTrimmed = store.clip.trimStartSec > 0.011 || store.clip.trimEndSec < full.duration - 0.011;
    trimCurrent.textContent = isTrimmed
      ? en
        ? `Using ${formatSeconds(store.clip.durationSec, language)} of ${formatSeconds(full.duration, language)}`
        : `현재 ${formatSeconds(store.clip.durationSec)} 사용 · 전체 ${formatSeconds(full.duration)}`
      : en
        ? `Using full clip (${formatSeconds(full.duration, language)})`
        : `전체 사용 중 (${formatSeconds(full.duration)})`;
    trimResetBtn.hidden = !isTrimmed;
  };

  const renderPrinciple = (info: KindInfo): void => {
    const explanation = activeExplanation(info);
    if (!explanation || !store.clip.result || !store.clip.resultParams) {
      principlePanel.innerHTML = `
        <header class="panel-head panel-head--stack">
          <div>
            <p class="eyebrow">HOW IT CHANGES</p>
            <h2 id="principle-title" class="panel-title">${tr("무엇을 바꿨나요?", "What changed?")}</h2>
          </div>
        </header>
        <p class="principle-empty">${tr(
          "아직 변신하지 않았어요. 프리셋 카드를 고르면 소리에 어떤 변화를 주는지 세 줄로 알려 드려요. 소리 없이도 파형과 숫자만으로 비교할 수 있어요.",
          "Nothing transformed yet. Pick a preset card and we'll explain the change in three lines. You can compare with waveforms and numbers even without sound.",
        )}</p>
      `;
      return;
    }
    const originalDur = store.clip.durationSec;
    const resultDur = store.clip.result.duration;
    const ratio = originalDur > 0 ? resultDur / originalDur : 1;
    const diff = resultDur - originalDur;
    const diffText =
      Math.abs(diff) < 0.05
        ? tr("길이는 원본과 거의 같아요.", "Length is about the same as the original.")
        : diff < 0
          ? en
            ? `Length is ${Math.abs(diff).toFixed(1)}s shorter. (${ratio.toFixed(2)}×)`
            : `길이가 ${Math.abs(diff).toFixed(1)}초 짧아졌어요. (${ratio.toFixed(2)}배)`
          : en
            ? `Length is ${diff.toFixed(1)}s longer, including the echo/reverb tail. (${ratio.toFixed(2)}×)`
            : `길이가 ${diff.toFixed(1)}초 길어졌어요. 울림 꼬리가 포함된 길이예요. (${ratio.toFixed(2)}배)`;
    const rmsDb = activeRmsDb(store.clip.result);
    const peakDb = 20 * Math.log10(Math.max(peakOf(store.clip.result), 1e-6));
    const resultChannels = store.clip.result.numberOfChannels;
    const levelBits = en
      ? [
          `Auto loudness ${store.settings.autoLevel ? "on" : "off"}`,
          `Active loudness ${dbLabel(rmsDb)}`,
          `Peak ${dbLabel(peakDb)}`,
          resultChannels === 2 ? "Stereo 2 channels" : "Mono 1 channel",
        ].join(" · ")
      : [
          `자동 음량 맞춤 ${store.settings.autoLevel ? "켜짐" : "꺼짐"}`,
          `활성 음량 ${dbLabel(rmsDb)}`,
          `피크 ${dbLabel(peakDb)}`,
          resultChannels === 2 ? "스테레오 2채널" : "모노 1채널",
        ].join(" · ");
    principlePanel.dataset.accent = info.code === "custom" ? "custom" : info.code;
    principlePanel.innerHTML = `
      <header class="panel-head panel-head--stack">
        <div>
          <p class="eyebrow">HOW IT CHANGES</p>
          <h2 id="principle-title" class="panel-title">${escapeHtml(info.label)}${en ? " — what changed?" : ", 무엇을 바꿨나요?"}</h2>
        </div>
      </header>
      <div class="principle-body">
        <ul class="principle-lines">
          ${explanation.lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
        </ul>
        <div class="duration-compare">
          <div class="duration-compare__pair">
            <span class="duration-compare__label">${tr("원본", "Original")}</span>
            <strong>${formatDuration(originalDur)}</strong>
            <span class="duration-compare__arrow" aria-hidden="true">${icon("arrow-right", 16)}</span>
            <span class="duration-compare__label">${tr("변신", "Transformed")}</span>
            <strong>${formatDuration(resultDur)}</strong>
          </div>
          <p>${diffText}</p>
        </div>
        <div class="param-summary">
          <p class="param-summary__label">${tr("적용된 효과 수치", "Applied effect values")}</p>
          <ul class="chip-list">
            ${explanation.chips.map((chip) => `<li>${escapeHtml(chip)}</li>`).join("")}
          </ul>
        </div>
        <p class="level-note" id="loudness-note">${icon("volume", 15)} ${escapeHtml(levelBits)}</p>
      </div>
    `;
  };

  const renderPrediction = (): void => {
    const record = store.prediction;
    if (!record || !store.clip.result || !store.settings.predictionMode) {
      predictionResult.hidden = true;
      predictionResult.innerHTML = "";
      return;
    }
    const name = en ? record.labelEn : record.label;
    const bothCorrect = record.pitchCorrect && record.lengthCorrect;
    const verdict = bothCorrect
      ? tr("두 가지 모두 맞혔어요!", "Both predictions matched!")
      : record.pitchCorrect || record.lengthCorrect
        ? tr("하나는 맞혔어요!", "One prediction matched!")
        : tr("예측과 달랐어요 — 괜찮아요!", "Different from your guess — that's fine!");
    const row = (label: string, guess: string, actual: string, correct: boolean): string => `
      <div class="prediction-row" data-correct="${correct ? "true" : "false"}">
        <span class="prediction-row__label">${label}</span>
        <span class="prediction-row__pair"><span>${tr("예측", "Guess")} <strong>${escapeHtml(guess)}</strong></span><span class="prediction-arrow" aria-hidden="true">→</span><span>${tr("실제", "Actual")} <strong>${escapeHtml(actual)}</strong></span></span>
        <span class="prediction-mark">${correct ? `${icon("check", 15)} ${tr("맞음", "Matched")}` : `${icon("reset", 15)} ${tr("달랐음", "Different")}`}</span>
      </div>`;
    predictionResult.hidden = false;
    predictionResult.dataset.correct = bothCorrect ? "both" : "partial";
    predictionResult.innerHTML = `
      <header class="panel-head panel-head--wrap">
        <div>
          <p class="eyebrow">PREDICT &amp; OBSERVE</p>
          <h2 id="prediction-result-title" class="panel-title">${tr("나의 예측과 실제", "Your prediction vs actual")}</h2>
        </div>
        <span class="prediction-verdict">${escapeHtml(verdict)}</span>
      </header>
      <p class="prediction-lead">${en ? `You tried the ${escapeHtml(name)} effect.` : `‘${escapeHtml(name)}’ 효과를 적용했어요.`}</p>
      <div class="prediction-grid">
        ${row(tr("높이", "Pitch"), predictionPitchLabel(record.guess.pitch, language), predictionPitchLabel(record.actual.pitch, language), record.pitchCorrect)}
        ${row(tr("길이", "Length"), predictionLengthLabel(record.guess.length, language), predictionLengthLabel(record.actual.length, language), record.lengthCorrect)}
      </div>
      <p class="prediction-hint">${tr(
        "틀려도 괜찮아요. 예측과 실제가 왜 달랐는지 원리 카드와 파형에서 확인해 보세요.",
        "It is fine to be wrong. Check the explanation and waveform to see why your guess differed.",
      )}</p>
    `;
  };

  const askPrediction = (preset: Preset): Promise<"cancel" | "skip" | PredictionInput> =>
    new Promise((resolve) => {
      let chosenPitch: string | null = null;
      let chosenLength: string | null = null;
      const presetName = presetLabel(preset, language);
      predictionDialog.innerHTML = `
        <div class="dialog__panel prediction-panel">
          <header class="dialog__head">
            <div>
              <p class="eyebrow">PREDICT &amp; OBSERVE</p>
              <h2 id="prediction-title" class="dialog__title" tabindex="-1">${tr("변신하기 전에 예측해 볼까요?", "Predict before transforming")}</h2>
            </div>
            <button type="button" class="icon-btn" data-pred-close aria-label="${tr("예측 닫기", "Close prediction")}">${icon("close", 20)}</button>
          </header>
          <p class="dialog__lead">${en ? `When you apply ${escapeHtml(presetName)}, how will the pitch and length change?` : `‘${escapeHtml(presetName)}’을 적용하면 높이와 길이는 어떻게 변할까요?`}</p>
          <div class="prediction-group" role="group" aria-labelledby="pred-pitch-label">
            <span class="prediction-group__label" id="pred-pitch-label">${tr("높이", "Pitch")}</span>
            <div class="prediction-chips">
              ${PREDICTION_PITCH_OPTIONS.map((option) => `<button type="button" class="prediction-chip" data-pred-pitch="${option}" aria-pressed="false">${escapeHtml(predictionPitchLabel(option, language))}</button>`).join("")}
            </div>
          </div>
          <div class="prediction-group" role="group" aria-labelledby="pred-length-label">
            <span class="prediction-group__label" id="pred-length-label">${tr("길이", "Length")}</span>
            <div class="prediction-chips">
              ${PREDICTION_LENGTH_OPTIONS.map((option) => `<button type="button" class="prediction-chip" data-pred-length="${option}" aria-pressed="false">${escapeHtml(predictionLengthLabel(option, language))}</button>`).join("")}
            </div>
          </div>
          <div class="dialog__actions dialog__actions--split">
            <button type="button" class="btn btn--ghost" data-pred-skip>${tr("예측 없이 변신하기", "Transform without guessing")}</button>
            <button type="button" class="btn btn--primary" id="prediction-submit" disabled>${tr("이 예측으로 변신하기", "Transform with this guess")}</button>
          </div>
        </div>
      `;
      const controller = new AbortController();
      const { signal } = controller;
      const submit = predictionDialog.querySelector<HTMLButtonElement>("#prediction-submit");
      const finish = (value: "cancel" | "skip" | PredictionInput): void => {
        controller.abort();
        if (predictionDialog.open) predictionDialog.close();
        resolve(value);
      };
      predictionDialog.querySelectorAll<HTMLButtonElement>("[data-pred-pitch]").forEach((button) => {
        button.addEventListener("click", () => {
          chosenPitch = button.dataset.predPitch ?? null;
          predictionDialog.querySelectorAll<HTMLButtonElement>("[data-pred-pitch]").forEach((other) => {
            other.setAttribute("aria-pressed", other === button ? "true" : "false");
            other.classList.toggle("is-active", other === button);
          });
          if (submit) submit.disabled = !(chosenPitch && chosenLength);
        }, { signal });
      });
      predictionDialog.querySelectorAll<HTMLButtonElement>("[data-pred-length]").forEach((button) => {
        button.addEventListener("click", () => {
          chosenLength = button.dataset.predLength ?? null;
          predictionDialog.querySelectorAll<HTMLButtonElement>("[data-pred-length]").forEach((other) => {
            other.setAttribute("aria-pressed", other === button ? "true" : "false");
            other.classList.toggle("is-active", other === button);
          });
          if (submit) submit.disabled = !(chosenPitch && chosenLength);
        }, { signal });
      });
      submit?.addEventListener("click", () => {
        if (!chosenPitch || !chosenLength) return;
        finish({ pitch: chosenPitch as PredictionInput["pitch"], length: chosenLength as PredictionInput["length"] });
      }, { signal });
      predictionDialog.querySelector("[data-pred-skip]")?.addEventListener("click", () => finish("skip"), { signal });
      predictionDialog.querySelector("[data-pred-close]")?.addEventListener("click", () => finish("cancel"), { signal });
      predictionDialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        finish("cancel");
      }, { signal });
      predictionDialog.addEventListener("click", (event) => {
        if (event.target === predictionDialog) finish("cancel");
      }, { signal });
      if (!predictionDialog.open) predictionDialog.showModal();
      window.setTimeout(() => {
        if (predictionDialog.open) predictionDialog.querySelector<HTMLElement>("#prediction-title")?.focus();
      }, 0);
    });

  const renderPins = (): void => {
    const pins = store.pins;
    if (pinRenameId && !pins.some((pin) => pin.id === pinRenameId)) pinRenameId = null;
    pinsCount.textContent = `${pins.length}/${MAX_PINS}`;
    const hasResult = Boolean(store.clip.result) && Boolean(store.clip.resultParams);
    pinAddBtn.disabled = !hasResult || busy || pins.length >= MAX_PINS;
    if (pins.length === 0) {
      pinsList.innerHTML = `<p class="pins-empty">${tr(
        "아직 고정한 결과가 없어요. 변신 결과가 나오면 <b>현재 결과 고정</b>을 눌러 원본과 번갈아 들어 보세요.",
        "No pinned results yet. After transforming, press <b>Pin current result</b> to compare it with the original.",
      )}</p>`;
      return;
    }
    const current = hasResult ? store.clip.result : null;
    pinsList.innerHTML = pins
      .map((pin) => {
        const rms = activeRmsDb(pin.buffer);
        const peakDb = 20 * Math.log10(Math.max(peakOf(pin.buffer), 1e-6));
        const renaming = pinRenameId === pin.id;
        let deltaText: string;
        if (!current) {
          deltaText = en ? "Transform the voice to compare deltas." : "변신하면 현재 결과와의 차이를 보여 줘요.";
        } else {
          const dDur = pin.buffer.duration - current.duration;
          const dRms = rms - activeRmsDb(current);
          const durStr =
            Math.abs(dDur) < 0.05
              ? en
                ? "length same"
                : "길이 같음"
              : en
                ? `length ${dDur > 0 ? "+" : ""}${dDur.toFixed(1)}s`
                : `길이 ${dDur > 0 ? "+" : ""}${dDur.toFixed(1)}초`;
          const rmsStr =
            Number.isFinite(dRms) && Math.abs(dRms) >= 0.05
              ? en
                ? `loudness ${dRms > 0 ? "+" : ""}${dRms.toFixed(1)}dB`
                : `음량 ${dRms > 0 ? "+" : ""}${dRms.toFixed(1)}dB`
              : en
                ? "loudness same"
                : "음량 같음";
          deltaText = `${en ? "vs current" : "현재 대비"} · ${durStr} · ${rmsStr}`;
        }
        return `
          <article class="pin-card" data-pin-id="${escapeHtml(pin.id)}" data-accent="${escapeHtml(pin.accentCode)}">
            <header class="pin-card__head">
              <div class="pin-card__title">
                <span class="pin-card__dot" aria-hidden="true"></span>
                ${
                  renaming
                    ? `<input type="text" class="pin-rename-input" data-pin-rename-input="${escapeHtml(pin.id)}" value="${escapeHtml(pin.label)}" maxlength="24" aria-label="${tr("핀 이름", "Pin name")}" />`
                    : `<strong>${escapeHtml(pin.label)}</strong>`
                }
              </div>
              <span class="pin-card__len">${formatDuration(pin.buffer.duration)}</span>
            </header>
            ${
              renaming
                ? `<div class="pin-rename-actions">
                    <button type="button" class="btn btn--primary btn--small" data-pin-rename-save="${escapeHtml(pin.id)}">${icon("check", 14)} ${tr("저장", "Save")}</button>
                    <button type="button" class="btn btn--ghost btn--small" data-pin-rename-cancel="${escapeHtml(pin.id)}">${tr("취소", "Cancel")}</button>
                  </div>`
                : ""
            }
            <div class="pin-card__spark" aria-hidden="true">${sparklineSvg(pin.buffer)}</div>
            <p class="pin-card__delta">${escapeHtml(deltaText)}</p>
            <p class="pin-card__meta">${en ? "Active loudness" : "활성 음량"} ${dbLabel(rms)} · ${en ? "Peak" : "피크"} ${dbLabel(peakDb)}${pin.buffer.numberOfChannels === 2 ? (en ? " · Stereo" : " · 스테레오") : ""}</p>
            <div class="pin-card__actions">
              <button type="button" class="btn btn--secondary btn--small pin-play" data-pin-play="${escapeHtml(pin.id)}" aria-pressed="false">${icon("play", 15)} ${tr("듣기", "Play")}</button>
              <button type="button" class="btn btn--ghost btn--small" data-pin-wav="${escapeHtml(pin.id)}">${icon("download", 15)} WAV</button>
              <button type="button" class="btn btn--ghost btn--small" data-pin-rename="${escapeHtml(pin.id)}">${icon("settings", 15)} ${tr("이름", "Rename")}</button>
              <button type="button" class="btn btn--ghost btn--small" data-pin-remove="${escapeHtml(pin.id)}">${icon("trash", 15)} ${tr("빼기", "Remove")}</button>
            </div>
          </article>
        `;
      })
      .join("");
    syncPinButtons(player.getState());
  };

  const syncPinButtons = (state: PlaybackState): void => {
    for (const button of qsa<HTMLButtonElement>(pinsList, "[data-pin-play]")) {
      const active = state.playing && state.kind === "pin" && button.dataset.pinPlay === activePinId;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    }
  };

  const refreshSpectrum = async (): Promise<void> => {
    if (vizMode !== "spectrum" || destroyed) return;
    const clip = store.clip;
    const original = clip.original;
    if (!original) return;
    const token = ++spectrumToken;
    const result = clip.result;
    const params = clip.resultParams;
    const hasResult = Boolean(result && params);
    spectrumStatus.hidden = false;
    spectrumStatus.textContent = tr("주파수 지도를 그리는 중…", "Drawing frequency map…");
    spectrumSummary.hidden = true;
    try {
      const module = await import("./spectrogram-view");
      if (destroyed || token !== spectrumToken || vizMode !== "spectrum") return;
      if (!spectrumView) spectrumView = new module.SpectrogramView(spectrumCanvas);
      const accentCode = hasResult ? currentKind().code : "custom";
      spectrumCanvas.dataset.accent = accentCode;
      const summary = await spectrumView.render({
        original,
        result: hasResult ? result : null,
        params: hasResult ? params : null,
        language: getLanguage(),
      });
      if (destroyed || token !== spectrumToken || !spectrumView || !summary) return;
      spectrumSummary.textContent = summary;
      spectrumSummary.hidden = false;
      spectrumStatus.hidden = true;
      spectrumCanvas.setAttribute("aria-label", module.spectrogramAriaLabel(summary, hasResult, getLanguage()));
    } catch {
      if (destroyed || token !== spectrumToken) return;
      spectrumStatus.hidden = false;
      spectrumStatus.textContent = tr("주파수 지도를 그리지 못했어요. 다시 시도해 주세요.", "Could not draw the frequency map. Please try again.");
    }
  };

  const setVizMode = (mode: VizMode): void => {
    if (vizMode === mode) return;
    vizMode = mode;
    vizWaveBtn.classList.toggle("is-active", mode === "wave");
    vizSpectrumBtn.classList.toggle("is-active", mode === "spectrum");
    vizWaveBtn.setAttribute("aria-pressed", mode === "wave" ? "true" : "false");
    vizSpectrumBtn.setAttribute("aria-pressed", mode === "spectrum" ? "true" : "false");
    waveWrap.hidden = mode !== "wave";
    waveSummary.hidden = mode !== "wave";
    waveLegend.hidden = mode !== "wave";
    spectrumWrap.hidden = mode !== "spectrum";
    spectrumSummary.hidden = mode !== "spectrum" || !spectrumSummary.textContent;
    if (mode === "spectrum") {
      void refreshSpectrum();
    } else {
      spectrumToken += 1;
      wave.redraw();
    }
  };

  const renderResultArea = (animate: boolean): void => {
    const clip = store.clip;
    const original = clip.original;
    if (!original) return;
    const info = currentKind();
    const hasResult = info.hasResult && clip.result !== null && clip.resultParams !== null;

    layoutEl.dataset.hasResult = hasResult ? "true" : "false";
    titleEl.textContent = hasResult
      ? en
        ? `Transformed into a ${info.label} voice`
        : `${info.label} 목소리로 변신했어요`
      : tr("어떤 목소리로 바꿔 볼까요?", "Which voice shall we try?");
    metaOriginalDuration.textContent = `${tr("원본", "Original")} ${formatSeconds(clip.durationSec, language)}`;
    quickPresets.hidden = !hasResult;

    legendOriginal.textContent = `${tr("원본", "Original")} ${formatDuration(original.duration)}`;
    legendResult.textContent = hasResult
      ? `${tr("변신", "Transformed")} ${formatDuration(clip.result!.duration)}`
      : tr("변신 대기 중", "Waiting for preset");

    let summary = tr(
      "아직 변신 결과가 없어요. 프리셋을 고르면 원본과 변신 파형을 나란히 비교해요.",
      "No result yet. Pick a preset to compare the original and transformed waveforms side by side.",
    );
    let ariaLabel = tr(
      `원본 ${formatSeconds(original.duration)} 파형. 아직 변신 결과가 없어요. 프리셋을 고르면 원본과 변신 파형을 나란히 비교할 수 있어요.`,
      `Original waveform, ${formatSeconds(original.duration, "en")}. No result yet. Pick a preset to compare the original and transformed waveforms.`,
    );
    if (hasResult && clip.result && clip.resultParams) {
      summary = buildWaveSummary(original.duration, clip.result.duration, clip.resultParams, language);
      ariaLabel = en
        ? `Original ${formatSeconds(original.duration, "en")} waveform compared with transformed ${formatSeconds(clip.result.duration, "en")} waveform. ${summary}`
        : `원본 ${formatSeconds(original.duration)} 파형과 변신 ${formatSeconds(clip.result.duration)} 파형 비교. ${summary}`;
    }
    waveSummary.textContent = summary;
    canvas.setAttribute("aria-label", ariaLabel);
    const accentCode = hasResult ? info.code : "custom";
    canvas.dataset.accent = accentCode;
    wavePanel.dataset.accent = accentCode;
    if (spectrumCanvas.dataset.accent !== accentCode) spectrumCanvas.dataset.accent = accentCode;
    const lanes: WaveLane[] = [
      { buffer: original, label: tr("원본", "Original") },
      { buffer: hasResult ? clip.result : null, label: tr("변신", "Transformed"), emptyText: tr("프리셋을 고르면 여기에 나타나요", "Pick a preset to see it here") },
    ];
    wave.setLanes(lanes, animate && hasResult);

    renderPrinciple(info);
    renderPrediction();
    setPickerPressed();
    syncTrimUI();

    playResultBtn.disabled = !hasResult;
    playSequenceBtn.disabled = !hasResult;
    downloadWavBtn.disabled = !hasResult || busy;
    downloadPngBtn.disabled = !hasResult || busy;
    tryAnotherBtn.disabled = !hasResult || busy;
    tuneInLabBtn.disabled = !hasResult || busy;
    pinAddBtn.disabled = !hasResult || busy || store.pins.length >= MAX_PINS;
    trimApplyBtn.disabled = busy;
    trimResetBtn.disabled = busy;
    picker.setAttribute("aria-busy", busy ? "true" : "false");
    picker.classList.toggle("is-busy", busy);
    pickerProcessing.hidden = !busy;
    for (const button of [...pickerButtons, ...quickButtons]) {
      if (busy) button.setAttribute("aria-disabled", "true");
      else button.removeAttribute("aria-disabled");
    }
    pinsCount.textContent = `${store.pins.length}/${MAX_PINS}`;
    renderPins();

    if (vizMode === "spectrum" && !spectrumWrap.hidden) void refreshSpectrum();
    if (!hasResult) player.stop();
  };

  const updatePlayback = (state: PlaybackState): void => {
    if (destroyed) return;
    const hasResult = Boolean(store.clip.result);
    const activeKind = state.playing ? state.kind : null;
    if (activeKind !== "pin") activePinId = null;
    playOriginalBtn.classList.toggle("is-active", activeKind === "original");
    playResultBtn.classList.toggle("is-active", activeKind === "result");
    playSequenceBtn.classList.toggle("is-active", activeKind === "sequence");
    playOriginalBtn.setAttribute("aria-pressed", activeKind === "original" ? "true" : "false");
    playResultBtn.setAttribute("aria-pressed", activeKind === "result" ? "true" : "false");
    playSequenceBtn.setAttribute("aria-pressed", activeKind === "sequence" ? "true" : "false");
    playStatus.classList.toggle("is-playing", state.playing);
    syncPinButtons(state);

    const text = playbackDescription(state);
    if (text !== playingStatusText) {
      playingStatusText = text;
      playStatusText.textContent = text;
    }

    if (!state.playing) {
      playProgress.max = 1;
      playProgress.value = 0;
      playTime.textContent = "0:00 / 0:00";
    } else {
      playProgress.max = Math.max(0.1, state.durationSec);
      playProgress.value = Math.min(state.durationSec, state.positionSec);
      playTime.textContent = `${formatPlaybackTime(state.positionSec)} / ${formatPlaybackTime(state.durationSec)}`;
    }
    if (!hasResult && activeKind && activeKind !== "original") player.stop();
  };

  const applyPreset = async (presetId: PresetId, guess: PredictionInput | null = null): Promise<void> => {
    if (busy || destroyed) return;
    const original = store.clip.original;
    if (!original) return;
    const preset = getPreset(presetId);
    const params: EffectParams = cloneParams(preset.params);
    const token = ++operationToken;
    busy = true;
    store.clip.processing = true;
    store.prediction = null;
    player.stop();
    renderResultArea(false);
    try {
      const rendered = await applyParams(original, params, 44100, {
        autoLevel: store.settings.autoLevel,
        stereo: store.settings.stereo,
      });
      if (token !== operationToken) return;
      if (destroyed) {
        store.clip.processing = false;
        return;
      }
      store.clip.result = rendered;
      store.clip.resultParams = cloneParams(params);
      store.clip.presetId = presetId;
      store.clip.customParams = null;
      store.clip.processing = false;
      busy = false;
      store.prediction = guess
        ? evaluatePrediction({
            params,
            originalDurationSec: original.duration,
            resultDurationSec: rendered.duration,
            guess,
            label: preset.label,
            labelEn: preset.labelEn,
          })
        : null;
      renderResultArea(true);
      if (vizMode === "spectrum") playStatusText.textContent = playbackDescription(player.getState());
      const presetName = presetLabel(preset, language);
      announceEl.textContent = en
        ? `The ${presetName} result is ready. Press Play result to listen.`
        : `‘${presetName}’ 변신 결과가 준비됐어요. 결과 듣기를 눌러 들어 보세요.`;
    } catch (error) {
      if (token !== operationToken) return;
      store.clip.processing = false;
      busy = false;
      if (destroyed) return;
      renderResultArea(false);
      const message = error instanceof Error ? error.message : EFFECT_ERROR_MESSAGE;
      showToast(message || EFFECT_ERROR_MESSAGE, "error", 6000);
    }
  };

  const handlePresetRequest = async (presetId: PresetId): Promise<void> => {
    if (busy || destroyed) return;
    let guess: PredictionInput | null = null;
    if (store.settings.predictionMode) {
      const outcome = await askPrediction(getPreset(presetId));
      if (outcome === "cancel" || destroyed) return;
      if (outcome !== "skip") guess = outcome;
    }
    await applyPreset(presetId, guess);
  };

  for (const button of [...pickerButtons, ...quickButtons]) {
    button.addEventListener("click", () => {
      const id = button.dataset.preset as PresetId | undefined;
      if (id) void handlePresetRequest(id);
    });
  }

  // --- Trim -------------------------------------------------------------
  trimStart.addEventListener("input", () => {
    const end = Number(trimEnd.value);
    let start = Number(trimStart.value);
    start = Math.min(start, Math.max(0, end - MIN_CLIP_SEC));
    start = Math.max(0, start);
    trimStart.value = String(start);
    updateTrimReadouts();
  });
  trimEnd.addEventListener("input", () => {
    const start = Number(trimStart.value);
    let end = Number(trimEnd.value);
    end = Math.max(end, Math.min(Number(trimEnd.max), start + MIN_CLIP_SEC));
    trimEnd.value = String(end);
    updateTrimReadouts();
  });
  const applyTrim = (): void => {
    if (busy) return;
    const clip = store.clip;
    const full = clip.fullOriginal ?? clip.original;
    if (!full) return;
    const start = Math.max(0, Math.min(Number(trimStart.value), full.duration));
    const end = Math.min(full.duration, Math.max(start + MIN_CLIP_SEC, Number(trimEnd.value)));
    if (end - start < MIN_CLIP_SEC - 1e-4) {
      showToast(tr("최소 0.2초는 남겨 주세요.", "Keep at least 0.2 seconds."), "error");
      return;
    }
    const isFull = start <= 0.011 && end >= full.duration - 0.011;
    const nextBuffer = isFull ? full : trimBuffer(full, start, end);
    operationToken += 1;
    busy = false;
    clip.processing = false;
    player.stop();
    clip.original = nextBuffer;
    clip.durationSec = nextBuffer.duration;
    clip.trimStartSec = isFull ? 0 : start;
    clip.trimEndSec = isFull ? full.duration : end;
    clip.result = null;
    clip.resultParams = null;
    clip.presetId = null;
    clip.customParams = null;
    store.prediction = null;
    store.clearPins();
    renderResultArea(false);
    announceEl.textContent = isFull
      ? tr("전체 구간으로 되돌렸어요. 프리셋을 다시 골라 주세요.", "Restored the full clip. Please choose a preset again.")
      : en
        ? `Trimmed the clip to ${formatSeconds(nextBuffer.duration, "en")}. Pick a preset to transform it.`
        : `클립을 ${formatSeconds(nextBuffer.duration)}로 다듬었어요. 프리셋을 골라 변신해 보세요.`;
  };
  trimApplyBtn.addEventListener("click", applyTrim);
  trimResetBtn.addEventListener("click", () => {
    if (busy) return;
    const clip = store.clip;
    const full = clip.fullOriginal ?? clip.original;
    if (!full) return;
    player.stop();
    clip.original = full;
    clip.durationSec = full.duration;
    clip.trimStartSec = 0;
    clip.trimEndSec = full.duration;
    clip.result = null;
    clip.resultParams = null;
    clip.presetId = null;
    clip.customParams = null;
    operationToken += 1;
    store.prediction = null;
    store.clearPins();
    renderResultArea(false);
    announceEl.textContent = tr("트림을 되돌렸어요. 원본 전체 길이로 돌아왔어요.", "Trim undone. The full original clip is back.");
  });

  // --- Visualization toggle --------------------------------------------
  vizWaveBtn.addEventListener("click", () => setVizMode("wave"));
  vizSpectrumBtn.addEventListener("click", () => setVizMode("spectrum"));

  // --- Comparison pins --------------------------------------------------
  pinAddBtn.addEventListener("click", () => {
    const clip = store.clip;
    if (!clip.result || !clip.resultParams || busy) return;
    if (store.pins.length >= MAX_PINS) {
      showToast(
        tr("비교 핀은 최대 2개까지 고정할 수 있어요. 하나를 빼고 다시 시도해 주세요.", "You can pin up to two results. Remove one and try again."),
        "info",
        3600,
      );
      return;
    }
    const info = currentKind();
    const added = store.addPin({
      label: info.label,
      accentCode: info.code,
      params: clip.resultParams,
      buffer: clip.result,
    });
    if (!added) return;
    renderPins();
    announceEl.textContent = en
      ? `Pinned the ${info.label} result. ${store.pins.length} pinned.`
      : `비교 핀에 ‘${info.label}’ 결과를 고정했어요. ${store.pins.length}개 고정됨.`;
  });
  pinsList.addEventListener("click", (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const playBtn = target.closest<HTMLButtonElement>("[data-pin-play]");
    if (playBtn) {
      const pin = store.pins.find((item) => item.id === playBtn.dataset.pinPlay);
      if (!pin) return;
      const state = player.getState();
      if (state.playing && state.kind === "pin" && activePinId === pin.id) {
        player.stop();
      } else {
        activePinId = pin.id;
        player.playPin(pin.buffer, pin.label);
        syncPinButtons(player.getState());
      }
      return;
    }
    const wavBtn = target.closest<HTMLButtonElement>("[data-pin-wav]");
    if (wavBtn) {
      const pin = store.pins.find((item) => item.id === wavBtn.dataset.pinWav);
      if (!pin) return;
      const stereo = pin.buffer.numberOfChannels === 2;
      const filename = buildWavFilename(`pin-${pin.accentCode}${stereo ? "-stereo" : ""}`);
      downloadWav(pin.buffer, filename);
      showToast(en ? `Pinned WAV created: ${filename}` : `핀 WAV 파일을 만들었어요: ${filename}`, "success", 4800);
      return;
    }
    const renameBtn = target.closest<HTMLButtonElement>("[data-pin-rename]");
    if (renameBtn) {
      pinRenameId = renameBtn.dataset.pinRename ?? null;
      renderPins();
      const input = pinsList.querySelector<HTMLInputElement>("[data-pin-rename-input]");
      input?.focus();
      input?.select();
      return;
    }
    const saveRenameBtn = target.closest<HTMLButtonElement>("[data-pin-rename-save]");
    if (saveRenameBtn) {
      const id = saveRenameBtn.dataset.pinRenameSave as string;
      const input = pinsList.querySelector<HTMLInputElement>(`[data-pin-rename-input="${CSS.escape(id)}"]`);
      const next = input?.value.trim();
      const pin = store.pins.find((item) => item.id === id);
      if (pin && next) store.renamePin(id, next);
      pinRenameId = null;
      renderPins();
      announceEl.textContent = tr("핀 이름을 바꿨어요.", "Pin renamed.");
      return;
    }
    const cancelRenameBtn = target.closest<HTMLButtonElement>("[data-pin-rename-cancel]");
    if (cancelRenameBtn) {
      pinRenameId = null;
      renderPins();
      return;
    }
    const removeBtn = target.closest<HTMLButtonElement>("[data-pin-remove]");
    if (removeBtn) {
      const id = removeBtn.dataset.pinRemove as string;
      if (activePinId === id) player.stop();
      store.removePin(id);
      if (activePinId === id) activePinId = null;
      if (pinRenameId === id) pinRenameId = null;
      renderPins();
      announceEl.textContent = tr("비교 핀에서 뺐어요.", "Removed from compare pins.");
    }
  });
  pinsList.addEventListener("keydown", (event) => {
    const target = event.target as HTMLElement | null;
    if (!target || !target.matches("[data-pin-rename-input]")) return;
    if (event.key === "Enter") {
      event.preventDefault();
      const id = target.getAttribute("data-pin-rename-input") as string;
      const next = (target as HTMLInputElement).value.trim();
      if (id && next) store.renamePin(id, next);
      pinRenameId = null;
      renderPins();
    } else if (event.key === "Escape") {
      event.preventDefault();
      pinRenameId = null;
      renderPins();
    }
  });

  playOriginalBtn.addEventListener("click", () => {
    const original = store.clip.original;
    if (!original) return;
    const state = player.getState();
    if (state.playing && state.kind === "original") player.stop();
    else player.playOriginal(original);
  });

  playResultBtn.addEventListener("click", () => {
    const result = store.clip.result;
    if (!result) return;
    const state = player.getState();
    if (state.playing && state.kind === "result") player.stop();
    else player.playResult(result);
  });

  playSequenceBtn.addEventListener("click", () => {
    const original = store.clip.original;
    const result = store.clip.result;
    if (!original || !result) return;
    const state = player.getState();
    if (state.playing && state.kind === "sequence") player.stop();
    else player.playSequence(original, result, 1.5);
  });

  downloadWavBtn.addEventListener("click", () => {
    const result = store.clip.result;
    if (!result || busy) return;
    const info = currentKind();
    const code = result.numberOfChannels === 2 ? `${info.code}_stereo` : info.code;
    const filename = buildWavFilename(code);
    downloadWav(result, filename);
    showToast(en ? `WAV file created: ${filename}` : `WAV 파일을 만들었어요: ${filename}`, "success", 5200);
  });

  downloadPngBtn.addEventListener("click", () => {
    void (async () => {
      const result = store.clip.result;
      const original = store.clip.original;
      if (!result || !original || !store.clip.resultParams || busy) return;
      const info = currentKind();
      const explanation = activeExplanation(info);
      if (!explanation) return;
      const rootStyle = getComputedStyle(document.documentElement);
      const read = (name: string, fallback: string): string => rootStyle.getPropertyValue(name).trim() || fallback;
      const accentVar = info.preset ? info.preset.accentVar : "--accent";
      const palette: WaveformCardPalette = {
        accent: read(accentVar, read("--accent", "#3cf2c6")),
        bg: read("--bg", "#07101c"),
        panel: read("--panel", "#0d1a2b"),
        ink: read("--ink", "#e9f4f1"),
        muted: read("--muted", "#9db3bc"),
        line: read("--line", "rgba(140,180,190,.24)"),
        original: read("--wave-original", "#8da3ad"),
      };
      const blob = await renderWaveformCardPng(
        {
          title: info.label,
          originalDurationSec: original.duration,
          resultDurationSec: result.duration,
          original,
          result,
          explanation: explanation.lines,
          chips: explanation.chips,
        },
        palette,
      );
      if (!blob) {
        showToast(tr("파형 카드 이미지를 만들지 못했어요. 다시 시도해 주세요.", "Could not create the waveform card image. Please try again."), "error", 5500);
        return;
      }
      const suffix = result.numberOfChannels === 2 ? "_stereo" : "";
      const filename = buildPngFilename(`${info.code}${suffix}`);
      downloadBlob(blob, filename);
      showToast(en ? `Waveform card PNG created: ${filename}` : `파형 카드 PNG를 만들었어요: ${filename}`, "success", 5200);
    })();
  });

  tryAnotherBtn.addEventListener("click", () => {
    if (busy) return;
    operationToken += 1;
    busy = false;
    store.resetResult();
    renderResultArea(false);
    announceEl.textContent = tr("결과만 비웠어요. 다른 프리셋을 골라 보세요.", "Cleared the result only. Pick another preset.");
    const reduced = prefersReducedMotion(store.settings);
    pickerPanel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    pickerButtons[0]?.focus({ preventScroll: true });
  });

  tuneInLabBtn.addEventListener("click", () => {
    const params = store.clip.resultParams;
    if (!params) return;
    player.stop();
    store.updateLabDraft(cloneParams(params));
    store.labBanner = null;
    navigate("#/lab");
  });

  openDuoBtn.addEventListener("click", () => {
    const clip = store.clip;
    if (!clip.original) return;
    player.stop();
    store.duo.lineA = {
      original: clip.original,
      source: clip.originalSource,
      name: clip.originalName,
      effect: clip.result
        ? clip.presetId
          ? { kind: "preset", presetId: clip.presetId }
          : { kind: "custom", params: cloneParams(clip.resultParams as EffectParams) }
        : { kind: "original" },
      warnings: [],
    };
    if (!store.duo.lineB.original) {
      store.duo.lineB.effect = { kind: "preset", presetId: "giant" };
    }
    store.duo.result = null;
    store.duo.resultInfo = null;
    navigate("#/duo");
  });

  qs<HTMLButtonElement>(el, "#result-new-record").addEventListener("click", () => {
    void startNewRecordingFlow();
  });

  const onSettingsChanged = (): void => {
    wave.redraw();
    spectrumView?.redraw();
    renderPrediction();
    if (vizMode === "spectrum" && !spectrumWrap.hidden) void refreshSpectrum();
  };
  window.addEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);

  const unsubscribePlayer = player.subscribe(updatePlayback);
  renderResultArea(false);
  syncTrimUI();
  // Collapse trim by default; open automatically only when a trim is active.
  trimPanel.open = store.clip.trimStartSec > 0.011 || store.clip.trimEndSec < (store.clip.fullOriginal?.duration ?? store.clip.durationSec) - 0.011;

  return {
    el,
    destroy() {
      destroyed = true;
      operationToken += 1;
      spectrumToken += 1;
      busy = false;
      store.clip.processing = false;
      unsubscribePlayer();
      window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);
      player.stop();
      wave.destroy();
      spectrumView?.destroy();
      spectrumView = null;
      // Keep the rendered result in memory: navigating to the lab or help
      // should not throw away a clip the user may return to.
    },
  };
}


