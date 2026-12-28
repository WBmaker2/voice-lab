import { acquireUnloadGuard } from "../app/actions";
import { SETTINGS_CHANGED_EVENT } from "../app/events";
import { prefersReducedMotion, store } from "../app/store";
import {
  CaptureError,
  LEVEL_BAR_COUNT,
  RecorderSession,
  type CaptureResult,
  type LevelInfo,
} from "../audio/capture";
import { getDecodeContext } from "../audio/decode-context";
import { prepareCaptureResult, prepareFileClip } from "../audio/decode";
import { downloadWav } from "../audio/download";
import { EFFECT_ERROR_MESSAGE, applyParams } from "../audio/effects";
import { player } from "../audio/player";
import { DUO_GAP_SEC, DUO_MAX_SEC, concatBuffers } from "../domain/concat";
import { makeEffectPlan } from "../domain/effect-plan";
import {
  buildWavFilename,
  formatClock,
  formatDuration,
  formatPlaybackTime,
  formatSeconds,
  sanitizeFileName,
} from "../domain/format";
import { describeCustomParams, describeParamChips } from "../domain/params";
import { CORE_PRESETS, EXTRA_PRESETS, getPreset, isPresetId, presetExplanation, presetLabel } from "../domain/presets";
import { getLanguage, tr } from "../i18n";
import type { DuoLine, DuoLineEffect, EffectParams, Language } from "../domain/types";
import { isTooQuiet } from "../domain/peaks";
import { confirmAction } from "./dialogs";
import { escapeHtml, qs, qsa } from "./dom";
import { icon } from "./icons";
import { showToast } from "./toast";
import type { View } from "./view";
import { WaveformCanvas } from "./waveform-view";

type LineKey = "A" | "B";
type RecPhase = "idle" | "requesting" | "recording" | "stopping";

function lineObject(key: LineKey): DuoLine {
  return key === "A" ? store.duo.lineA : store.duo.lineB;
}

function setLine(key: LineKey, next: DuoLine): void {
  if (key === "A") store.duo.lineA = next;
  else store.duo.lineB = next;
}

function defaultEffect(key: LineKey): DuoLineEffect {
  return key === "B" ? { kind: "preset", presetId: "giant" } : { kind: "original" };
}

function effectParams(effect: DuoLineEffect): EffectParams | null {
  if (effect.kind === "original") return null;
  if (effect.kind === "preset") return getPreset(effect.presetId).params;
  return effect.params;
}

function effectLabel(effect: DuoLineEffect, language: Language = getLanguage()): string {
  if (effect.kind === "original") return tr("원래 목소리", "Original voice");
  if (effect.kind === "preset") return presetLabel(getPreset(effect.presetId), language);
  return tr("실험실 설정", "Lab recipe");
}

function effectValue(effect: DuoLineEffect): string {
  if (effect.kind === "original") return "original";
  if (effect.kind === "preset") return effect.presetId;
  return "custom";
}

function effectPreview<T extends DuoLineEffect>(effect: T): { chips: string[]; lines: [string, string, string] } | null {
  const params = effectParams(effect);
  const language = getLanguage();
  if (!params) return null;
  if (effect.kind === "preset") {
    const preset = getPreset(effect.presetId);
    return { chips: describeParamChips(params, language), lines: presetExplanation(preset, language) };
  }
  return { chips: describeParamChips(params, language), lines: describeCustomParams(params, language) };
}

function effectOptionsHtml(effect: DuoLineEffect): string {
  const selected = effectValue(effect);
  const language = getLanguage();
  const opt = (value: string, label: string, current: string): string =>
    `<option value="${value}"${value === current ? " selected" : ""}>${escapeHtml(label)}</option>`;
  return `
    ${opt("original", tr("원래 목소리 (효과 없음)", "Original voice (no effect)"), selected)}
    <optgroup label="${tr("기본 변신", "Core effects")}">
      ${CORE_PRESETS.map((preset) => opt(preset.id, presetLabel(preset, language), selected)).join("")}
    </optgroup>
    <optgroup label="${tr("더 많은 변신", "More effects")}">
      ${EXTRA_PRESETS.map((preset) => opt(preset.id, presetLabel(preset, language), selected)).join("")}
    </optgroup>
    ${effect.kind === "custom" ? opt("custom", tr("실험실 설정 (직접 조절)", "Lab recipe (custom)"), selected) : ""}
  `;
}

function effectDuration(effect: DuoLineEffect, originalDuration: number): number {
  const params = effectParams(effect);
  if (!params) return originalDuration;
  return makeEffectPlan(params, originalDuration).outputDurationSec;
}

export function renderDuoView(): View {
  const el = document.createElement("div");
  el.className = "view duo-view";
  const maxSec = store.settings.maxRecordSec;
  const language = getLanguage();
  const en = language === "en";
  const t = (ko: string, english: string): string => (en ? english : ko);

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="${store.clip.original ? "#/result" : "#/home"}">${icon("arrow-left", 16)} ${store.clip.original ? t("변신 결과", "Result") : t("홈", "Home")}</a>
      <span class="step-tag">STEP 04 · DIALOGUE SCENE</span>
    </div>

    <header class="page-head">
      <p class="eyebrow">TWO VOICES, ONE SCENE</p>
      <h1>${t("두 목소리로 대화 장면을 만들어요", "Build a dialogue scene with two voices")}</h1>
      <p>${t(
        `목소리 A와 B를 각각 녹음하거나 파일로 불러오고, 서로 다른 효과를 입혀 이어 붙여요. 두 목소리는 이 기기 메모리에서만 합쳐지고 최대 ${DUO_MAX_SEC}초까지 저장할 수 있어요.`,
        `Record or load Voice A and Voice B, give each a different effect, and join them. Both voices are combined only in this device's memory, up to ${DUO_MAX_SEC} seconds.`,
      )}</p>
    </header>

    <div class="duo-lines">
      ${(["A", "B"] as LineKey[])
        .map(
          (key) => `
        <section class="panel duo-line" data-line="${key}" aria-labelledby="duo-title-${key}">
          <header class="duo-line__head">
            <div class="duo-line__identity">
              <span class="duo-line__badge" aria-hidden="true">${key}</span>
              <div>
                <p class="eyebrow">${key === "A" ? "FIRST VOICE" : "SECOND VOICE"}</p>
                <h2 id="duo-title-${key}" class="panel-title">${t("목소리", "Voice")} ${key}</h2>
              </div>
            </div>
            <div class="duo-line__head-actions" data-duo-head-actions="${key}"></div>
          </header>
          <div class="duo-line__body" id="duo-body-${key}"></div>
          <input type="file" id="duo-file-${key}" class="visually-hidden" accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac,.webm" tabindex="-1" aria-hidden="true" />
          <p class="duo-line__error" id="duo-error-${key}" role="alert" hidden></p>
        </section>`,
        )
        .join("")}
    </div>

    <div class="duo-bottom">
      <section class="panel duo-merge-panel" aria-labelledby="duo-merge-title">
        <header class="panel-head panel-head--stack">
          <div>
            <p class="eyebrow">CUT &amp; JOIN</p>
            <h2 id="duo-merge-title" class="panel-title">${t("대화 장면 합치기", "Join dialogue scene")}</h2>
          </div>
        </header>
        <p class="duo-merge__desc">${t(
          `목소리 A 뒤에 <strong>${DUO_GAP_SEC}초</strong>의 조용한 간격을 두고 목소리 B를 이어 붙여요. 각 줄에 고른 효과가 먼저 적용돼요.`,
          `A short <strong>${DUO_GAP_SEC}-second</strong> silence separates Voice A and Voice B. Each line's chosen effect is applied first.`,
        )}</p>
        <div class="duo-estimate" id="duo-estimate">
          <span class="duo-estimate__label">${t("예상 길이", "Estimated length")}</span>
          <strong id="duo-estimate-value">${t("두 목소리를 모두 준비하면 알려 드려요", "Shown once both voices are ready")}</strong>
          <span class="duo-estimate__max">${t(`최대 ${DUO_MAX_SEC}초`, `Up to ${DUO_MAX_SEC}s`)}</span>
        </div>
        <div class="duo-merge__actions">
          <button type="button" class="btn btn--primary btn--hero" id="duo-merge-btn" disabled>
            ${icon("sparkle", 20)}<span>${t("대화 장면 합치기", "Join dialogue scene")}</span>
          </button>
          <button type="button" class="btn btn--ghost" id="duo-reset-all">${icon("reset", 17)} ${t("처음부터 다시", "Start over")}</button>
        </div>
        <p class="processing-line" id="duo-merge-processing" hidden><span class="spinner" aria-hidden="true"></span> ${t("두 목소리에 효과를 입히고 이어 붙이는 중…", "Applying effects and joining the two voices…")}</p>
        <p class="field-hint">${icon("lock", 14)} ${t("합친 장면도 메모리에만 있어요. WAV 내려받기를 누를 때만 파일이 생겨요.", "The joined scene stays in memory only. A file is created only when you press Download WAV.")}</p>
      </section>

      <section class="panel duo-result-panel" id="duo-result-panel" aria-labelledby="duo-result-title">
        <header class="panel-head panel-head--stack">
          <div>
            <p class="eyebrow">DIALOGUE SCENE</p>
            <h2 id="duo-result-title" class="panel-title" tabindex="-1">${t("완성된 대화 장면", "Finished dialogue scene")}</h2>
          </div>
        </header>
        <div id="duo-result-empty" class="duo-result-empty">
          <span class="duo-result-empty__icon">${icon("chat", 28)}</span>
          <p><strong>${t("아직 합친 장면이 없어요.", "No joined scene yet.")}</strong></p>
          <p>${t(
            "목소리 A와 B를 준비하고 각각 효과를 고른 뒤 <b>대화 장면 합치기</b>를 눌러 주세요.",
            "Prepare Voice A and B, choose an effect for each, then press <b>Join dialogue scene</b>.",
          )}</p>
        </div>
        <div id="duo-result-content" hidden>
          <p class="duo-result__meta" id="duo-result-meta"></p>
          <div class="notice-stack" id="duo-result-notices"></div>
          <div class="wave-canvas-wrap duo-wave-wrap">
            <canvas id="duo-canvas" class="wave-canvas duo-wave-canvas" data-accent="duo"></canvas>
          </div>
          <p class="visual-only-note" role="note">${icon("headphones", 17)} <span>${t(
            "시각 비교 모드가 켜져 있어 소리를 재생하지 않아요. 완성된 파형과 길이를 확인하고 WAV로 저장할 수 있어요.",
            "Visual-only mode is on, so no sound is played. Check the finished waveform and length; saving WAV still works.",
          )}</span></p>
          <div class="duo-result__transport">
            <button type="button" class="btn btn--primary duo-play-btn" id="duo-play" aria-pressed="false">${icon("play", 18)}<span>${t("대화 장면 듣기", "Play dialogue scene")}</span></button>
            <button type="button" class="btn btn--secondary" id="duo-download">${icon("download", 18)}<span>${t("WAV 내려받기", "Download WAV")}</span></button>
          </div>
          <div class="transport-progress">
            <progress id="duo-play-progress" max="1" value="0" aria-label="${t("대화 장면 재생 진행률", "Dialogue scene playback progress")}"></progress>
            <span id="duo-play-time" class="transport-time" aria-hidden="true">0:00 / 0:00</span>
          </div>
          <p class="duo-play-status" id="duo-play-status" role="status" aria-live="polite">${t("아직 재생하지 않았어요", "Not playing yet")}</p>
        </div>
      </section>
    </div>

    <p class="visually-hidden" id="duo-live" role="status" aria-live="polite" aria-atomic="true"></p>
  `;

  const live = qs<HTMLElement>(el, "#duo-live");
  const mergeBtn = qs<HTMLButtonElement>(el, "#duo-merge-btn");
  const mergeProcessing = qs<HTMLElement>(el, "#duo-merge-processing");
  const estimateValue = qs<HTMLElement>(el, "#duo-estimate-value");
  const estimateBox = qs<HTMLElement>(el, "#duo-estimate");
  const resultEmpty = qs<HTMLElement>(el, "#duo-result-empty");
  const resultContent = qs<HTMLElement>(el, "#duo-result-content");
  const resultMeta = qs<HTMLElement>(el, "#duo-result-meta");
  const resultNotices = qs<HTMLElement>(el, "#duo-result-notices");
  const resultTitle = qs<HTMLElement>(el, "#duo-result-title");
  const duoCanvas = qs<HTMLCanvasElement>(el, "#duo-canvas");
  const playBtn = qs<HTMLButtonElement>(el, "#duo-play");
  const downloadBtn = qs<HTMLButtonElement>(el, "#duo-download");
  const playProgress = qs<HTMLProgressElement>(el, "#duo-play-progress");
  const playTime = qs<HTMLElement>(el, "#duo-play-time");
  const playStatus = qs<HTMLElement>(el, "#duo-play-status");
  const fileInputs: Record<LineKey, HTMLInputElement> = {
    A: qs<HTMLInputElement>(el, "#duo-file-A"),
    B: qs<HTMLInputElement>(el, "#duo-file-B"),
  };

  const lineErrors: Record<LineKey, string | null> = { A: null, B: null };
  const levelAnnouncement: Record<LineKey, { category: string; at: number }> = {
    A: { category: "", at: 0 },
    B: { category: "", at: 0 },
  };
  const fileBusy: Record<LineKey, boolean> = { A: false, B: false };
  const decodeBusy: Record<LineKey, boolean> = { A: false, B: false };
  let activeSession: RecorderSession | null = null;
  let activeLine: LineKey | null = null;
  let activePhase: RecPhase = "idle";
  let releaseUnload: (() => void) | null = null;
  let lastSpokenSecond = -1;
  let merging = false;
  let mergeToken = 0;
  let destroyed = false;
  let duoWave: WaveformCanvas | null = null;
  let lastPlayStatus = "";
  let lastRenderHadResult = false;

  const announce = (message: string): void => {
    live.textContent = "";
    window.setTimeout(() => {
      if (!destroyed) live.textContent = message;
    }, 30);
  };

  const releaseUnloadGuard = (): void => {
    if (releaseUnload) {
      releaseUnload();
      releaseUnload = null;
    }
  };

  const anyLineBusy = (): boolean =>
    activeLine !== null || fileBusy.A || fileBusy.B || decodeBusy.A || decodeBusy.B || merging;

  const setLineControlsDisabled = (disabled: boolean): void => {
    el.querySelectorAll<HTMLSelectElement | HTMLButtonElement>(".duo-line select, .duo-ready button, .duo-line__head-actions button").forEach(
      (control) => {
        control.disabled = disabled;
      },
    );
  };

  const setLineError = (key: LineKey, message: string | null): void => {
    lineErrors[key] = message;
    const errorEl = qs<HTMLElement>(el, `#duo-error-${key}`);
    if (message) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  };

  const fillWarnings = (key: LineKey): void => {
    const box = el.querySelector<HTMLElement>(`#duo-warnings-${key}`);
    if (!box) return;
    box.replaceChildren();
    const warnings = lineObject(key).warnings;
    if (warnings.length === 0) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    for (const warning of warnings) {
      const p = document.createElement("p");
      p.className = "notice notice--warn";
      const ic = document.createElement("span");
      ic.className = "notice__icon";
      ic.innerHTML = icon("info", 15);
      const text = document.createElement("span");
      text.textContent = warning;
      p.append(ic, text);
      box.append(p);
    }
  };

  const fillFileName = (key: LineKey): void => {
    const line = lineObject(key);
    const nameEl = el.querySelector<HTMLElement>(`#duo-body-${key} [data-duo-name]`);
    if (nameEl) {
      if (line.source === "file" && line.name) {
        nameEl.textContent = line.name;
        nameEl.hidden = false;
      } else {
        nameEl.textContent = "";
        nameEl.hidden = true;
      }
    }
  };

  const renderHeadActions = (key: LineKey): void => {
    const box = qs<HTMLElement>(el, `[data-duo-head-actions="${key}"]`);
    const line = lineObject(key);
    if (activeLine === key || fileBusy[key] || decodeBusy[key] || !line.original) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = `<button type="button" class="btn btn--ghost btn--tiny" data-duo-clear="${key}" aria-label="${t(`목소리 ${key} 비우기`, `Clear voice ${key}`)}">${icon("trash", 15)} ${t("비우기", "Clear")}</button>`;
    box.querySelector<HTMLButtonElement>("[data-duo-clear]")?.addEventListener("click", () => {
      void clearLine(key);
    });
  };

  const renderLine = (key: LineKey): void => {
    const body = qs<HTMLElement>(el, `#duo-body-${key}`);
    const line = lineObject(key);
    renderHeadActions(key);

    if (activeLine === key) {
      const elapsedMax = maxSec;
      if (activePhase === "requesting") {
        body.innerHTML = `
          <div class="duo-record-state" data-rec-phase="requesting">
            <span class="spinner" aria-hidden="true"></span>
            <h3>${t("마이크 권한을 요청하고 있어요", "Asking for microphone permission")}</h3>
            <p>${t(
              `브라우저 위쪽 안내에서 ‘허용’을 누르면 목소리 ${key} 녹음이 시작돼요. 허용 전에는 아무것도 녹음되지 않아요.`,
              `Press Allow in the browser prompt to start recording Voice ${key}. Nothing is recorded before you allow it.`,
            )}</p>
            <button type="button" class="btn btn--ghost" id="duo-cancel-${key}">${icon("x", 16)} ${t("취소", "Cancel")}</button>
          </div>`;
        body.querySelector<HTMLButtonElement>(`#duo-cancel-${key}`)?.addEventListener("click", () => cancelActiveRecording());
      } else if (activePhase === "recording") {
        body.innerHTML = `
          <div class="duo-record-state duo-record-state--live" data-rec-phase="recording">
            <div class="duo-record-top">
              <p class="record-state"><span class="rec-dot" aria-hidden="true"></span><span>${t("녹음 중", "Recording")}</span></p>
              <p class="duo-timer" id="duo-timer-${key}">0:00.0 / ${formatClock(elapsedMax)}</p>
            </div>
            <div class="level-panel level-panel--compact" aria-label="${t(`목소리 ${key} 입력 레벨`, `Voice ${key} input level`)}">
              <div class="level-bars" id="duo-level-${key}" aria-hidden="true">
                ${Array.from({ length: LEVEL_BAR_COUNT }, () => `<span class="level-bar"></span>`).join("")}
              </div>
              <div class="level-readout">
                <span class="level-readout__label" id="duo-level-label-${key}">${t("입력 레벨: 기다리는 중", "Input level: waiting")}</span>
                <span class="level-readout__db" id="duo-level-db-${key}">-- dB</span>
              </div>
            </div>
            <progress class="record-progress" id="duo-progress-${key}" max="${elapsedMax}" value="0" aria-label="${t(`목소리 ${key} 녹음 진행률`, `Voice ${key} recording progress`)}"></progress>
            <p class="field-hint">${t(`마이크 가까이에서 또박또박 말해 보세요. 최대 ${maxSec}초가 되면 저절로 멈춰요.`, `Speak clearly near the microphone. Recording stops automatically at ${maxSec} seconds.`)}</p>
            <p class="visually-hidden" id="duo-level-live-${key}" aria-live="polite" aria-atomic="true"></p>
            <div class="record-action-row record-action-row--center">
              <button type="button" class="btn btn--recording" id="duo-stop-${key}">${icon("stop", 18)} ${t("녹음 정지", "Stop recording")}</button>
              <button type="button" class="btn btn--ghost" id="duo-cancel-${key}">${icon("trash", 16)} ${t("취소", "Cancel")}</button>
            </div>
          </div>`;
        body.querySelector<HTMLButtonElement>(`#duo-stop-${key}`)?.addEventListener("click", () => {
          void stopActiveRecording();
        });
        body.querySelector<HTMLButtonElement>(`#duo-cancel-${key}`)?.addEventListener("click", () => cancelActiveRecording());
        window.setTimeout(() => {
          if (!destroyed && activeLine === key && activePhase === "recording") {
            body.querySelector<HTMLButtonElement>(`#duo-stop-${key}`)?.focus();
          }
        }, 0);
      } else {
        body.innerHTML = `
          <div class="duo-record-state" data-rec-phase="stopping">
            <span class="spinner" aria-hidden="true"></span>
            <h3>${t(`목소리 ${key}를 다듬고 있어요…`, `Preparing Voice ${key}…`)}</h3>
            <p>${t(`최대 ${elapsedMax}초에 맞춰 자르고, 피크를 -1dBFS로 고르게 맞추는 중이에요.`, `Trimming to at most ${elapsedMax} seconds and level-matching the peak to -1dBFS.`)}</p>
          </div>`;
      }
      setLineError(key, null);
      return;
    }

    if (fileBusy[key] || decodeBusy[key]) {
      body.innerHTML = `
        <div class="duo-record-state" data-rec-phase="file">
          <span class="spinner" aria-hidden="true"></span>
          <h3>${t(`목소리 ${key}를 준비하고 있어요…`, `Preparing Voice ${key}…`)}</h3>
          <p>${t(`오디오를 이 기기 안에서만 읽고, 최대 ${maxSec}초에 맞춰 자르고 피크를 고르게 맞추는 중이에요.`, `Reading the audio only on this device, trimming to ${maxSec} seconds and matching the peak.`)}</p>
        </div>`;
      return;
    }

    if (!line.original) {
      body.innerHTML = `
        <div class="duo-empty">
          <span class="duo-empty__icon">${icon("mic", 28)}</span>
          <p><strong>${t(`아직 목소리 ${key}가 없어요.`, `No Voice ${key} yet.`)}</strong></p>
          <p>${key === "A" ? t("먼저 말을 거는 쪽이에요.", "This is the voice that speaks first.") : t("대답하는 쪽이에요. 기본으로 ‘거인’ 효과가 골라져 있어요.", "This voice answers. The Giant effect is selected by default.")} ${t(`최대 ${maxSec}초까지 녹음하거나 오디오 파일을 불러오세요.`, `Record up to ${maxSec} seconds or load an audio file.`)}</p>
          <div class="record-action-row record-action-row--center">
            <button type="button" class="btn btn--primary" id="duo-rec-${key}">${icon("mic", 18)} ${t("녹음하기", "Record")}</button>
            <button type="button" class="btn btn--secondary" id="duo-upload-${key}">${icon("upload", 18)} ${t("파일 불러오기", "Load file")}</button>
          </div>
        </div>`;
      body.querySelector<HTMLButtonElement>(`#duo-rec-${key}`)?.addEventListener("click", () => {
        void startRecording(key);
      });
      body.querySelector<HTMLButtonElement>(`#duo-upload-${key}`)?.addEventListener("click", () => {
        if (anyLineBusy() || merging) return;
        setLineError(key, null);
        fileInputs[key].value = "";
        fileInputs[key].click();
      });
      setLineError(key, lineErrors[key]);
      return;
    }

    const preview = effectPreview(line.effect);
    body.innerHTML = `
      <div class="duo-ready">
        <div class="duo-ready__clip">
          <span class="duo-ready__source">${icon(line.source === "file" ? "folder" : "mic", 17)} ${line.source === "file" ? t("파일에서 불러옴", "Loaded from file") : t("마이크로 녹음", "Recorded with mic")}</span>
          <strong class="duo-ready__duration">${formatDuration(line.original.duration)}</strong>
          <span class="duo-ready__name" data-duo-name hidden></span>
          <div class="duo-line__warnings" id="duo-warnings-${key}" hidden></div>
        </div>
        <div class="duo-effect-field">
          <label for="duo-effect-${key}">${t(`목소리 ${key}에 입힐 효과`, `Effect for Voice ${key}`)}</label>
          <select id="duo-effect-${key}" class="select-input">${effectOptionsHtml(line.effect)}</select>
          <div class="duo-effect-preview" id="duo-preview-${key}">
            ${
              preview
                ? `<p class="duo-effect-preview__label">${escapeHtml(effectLabel(line.effect))} · ${escapeHtml(preview.lines[0])}</p>
                   <ul class="chip-list">${preview.chips.map((chip) => `<li>${escapeHtml(chip)}</li>`).join("")}</ul>`
                : `<p class="duo-effect-preview__label">${t("효과 없이 원래 목소리 그대로 사용해요. 변신한 목소리가 필요하면 다른 효과를 골라 보세요.", "Uses the original voice with no effect. Choose another effect if you want a transformed voice.")}</p>`
            }
          </div>
        </div>
        <div class="record-action-row duo-ready__actions">
          <button type="button" class="btn btn--secondary btn--small" id="duo-rerecord-${key}">${icon("mic", 16)} ${t("다시 녹음", "Record again")}</button>
          <button type="button" class="btn btn--ghost btn--small" id="duo-reupload-${key}">${icon("upload", 16)} ${t("파일 바꾸기", "Change file")}</button>
        </div>
      </div>`;

    fillFileName(key);
    fillWarnings(key);
    qs<HTMLSelectElement>(body, `#duo-effect-${key}`).addEventListener("change", (event) => {
      if (merging || activeLine || fileBusy[key] || decodeBusy[key]) return;
      const value = (event.target as HTMLSelectElement).value;
      applyEffectChoice(key, value);
    });
    body.querySelector<HTMLButtonElement>(`#duo-rerecord-${key}`)?.addEventListener("click", () => {
      void startRecording(key);
    });
    body.querySelector<HTMLButtonElement>(`#duo-reupload-${key}`)?.addEventListener("click", () => {
      if (anyLineBusy() || merging) return;
      setLineError(key, null);
      fileInputs[key].value = "";
      fileInputs[key].click();
    });
  };

  const updatePreview = (key: LineKey): void => {
    const previewEl = el.querySelector<HTMLElement>(`#duo-preview-${key}`);
    const line = lineObject(key);
    if (!previewEl) return;
    const preview = effectPreview(line.effect);
    if (!preview) {
      previewEl.innerHTML = `<p class="duo-effect-preview__label">${t("효과 없이 원래 목소리 그대로 사용해요. 변신한 목소리가 필요하면 다른 효과를 골라 보세요.", "Uses the original voice with no effect. Choose another effect if you want a transformed voice.")}</p>`;
      return;
    }
    previewEl.innerHTML = `<p class="duo-effect-preview__label">${escapeHtml(effectLabel(line.effect))} · ${escapeHtml(preview.lines[0])}</p><ul class="chip-list">${preview.chips.map((chip) => `<li>${escapeHtml(chip)}</li>`).join("")}</ul>`;
  };

  const updateDuoTimer = (key: LineKey, elapsed: number, limit: number): void => {
    const timerEl = el.querySelector<HTMLElement>(`#duo-timer-${key}`);
    if (timerEl) timerEl.textContent = `${formatDuration(Math.min(limit, elapsed))} / ${formatClock(limit)}`;
    const progress = el.querySelector<HTMLProgressElement>(`#duo-progress-${key}`);
    if (progress) {
      progress.value = Math.min(limit, Math.max(0, elapsed));
      progress.setAttribute("aria-valuetext", en ? `${Math.min(limit, elapsed).toFixed(1)}s of ${limit}s` : `${Math.min(limit, elapsed).toFixed(1)}초 / ${limit}초`);
    }
  };

  const updateDuoMeter = (key: LineKey, level: LevelInfo): void => {
    const bars = qsa<HTMLElement>(el, `#duo-level-${key} .level-bar`);
    bars.forEach((bar, index) => bar.classList.toggle("is-on", index < level.bars));
    const label = el.querySelector<HTMLElement>(`#duo-level-label-${key}`);
    if (label) label.textContent = en ? `Input level: ${level.label}` : `입력 레벨: ${level.label}`;
    const db = el.querySelector<HTMLElement>(`#duo-level-db-${key}`);
    if (db) db.textContent = `${Math.round(level.db)} dB`;
    // Announce category changes sparingly so the meter is useful without a screen.
    const state = levelAnnouncement[key];
    const now = performance.now();
    if (level.category !== state.category && (state.category === "" || now - state.at >= 1500)) {
      state.category = level.category;
      state.at = now;
      const liveEl = el.querySelector<HTMLElement>(`#duo-level-live-${key}`);
      if (liveEl) liveEl.textContent = en ? `Input level: ${level.label}` : `입력 레벨: ${level.label}`;
    }
  };

  const updateEstimate = (): void => {
    const a = lineObject("A");
    const b = lineObject("B");
    const canBoth = Boolean(a.original && b.original);
    let estimateText: string = t("두 목소리를 모두 준비하면 알려 드려요", "Shown once both voices are ready");
    let over = false;
    if (canBoth && a.original && b.original) {
      const total =
        effectDuration(a.effect, a.original.duration) + DUO_GAP_SEC + effectDuration(b.effect, b.original.duration);
      over = total > DUO_MAX_SEC + 1e-6;
      estimateText = en
        ? `About ${total.toFixed(1)}s${over ? ` · cut at ${DUO_MAX_SEC}s` : ""}`
        : `약 ${total.toFixed(1)}초${over ? ` · ${DUO_MAX_SEC}초에서 뒤쪽이 잘려요` : ""}`;
    }
    estimateValue.textContent = estimateText;
    estimateBox.classList.toggle("is-over", over);
    const canMerge = canBoth && !anyLineBusy() && !merging;
    mergeBtn.disabled = !canMerge;
    mergeBtn.setAttribute("aria-disabled", canMerge ? "false" : "true");
    mergeBtn.classList.toggle("is-busy", merging);
    mergeProcessing.hidden = !merging;
  };

  const resetResultPanelPlaybackUi = (): void => {
    playBtn.classList.remove("is-active");
    playBtn.setAttribute("aria-pressed", "false");
    playProgress.max = 1;
    playProgress.value = 0;
    playTime.textContent = "0:00 / 0:00";
    playStatus.textContent = t("아직 재생하지 않았어요", "Not playing yet");
    lastPlayStatus = playStatus.textContent;
  };

  const renderResultPanel = (animate = false): void => {
    const duo = store.duo;
    const hasResult = Boolean(duo.result && duo.resultInfo);
    resultEmpty.hidden = hasResult;
    resultContent.hidden = !hasResult;
    resultNotices.replaceChildren();

    if (!hasResult || !duo.result || !duo.resultInfo) {
      lastRenderHadResult = false;
      resetResultPanelPlaybackUi();
      return;
    }

    const info = duo.resultInfo;
    const a = lineObject("A");
    const b = lineObject("B");
    const aDur = a.original ? effectDuration(a.effect, a.original.duration) : 0;
    const bDur = b.original ? effectDuration(b.effect, b.original.duration) : 0;
    resultMeta.textContent = en
      ? `Voice A (${info.aLabel}) ${formatSeconds(aDur, language)} → ${DUO_GAP_SEC}s pause → Voice B (${info.bLabel}) ${formatSeconds(bDur, language)} · Total ${formatDuration(duo.result.duration)}`
      : `목소리 A (${info.aLabel}) ${formatSeconds(aDur)} → ${DUO_GAP_SEC}초 쉼 → 목소리 B (${info.bLabel}) ${formatSeconds(bDur)} · 완성 ${formatDuration(duo.result.duration)}`;

    const addNotice = (text: string): void => {
      const p = document.createElement("p");
      p.className = "notice notice--warn";
      const ic = document.createElement("span");
      ic.className = "notice__icon";
      ic.innerHTML = icon("info", 16);
      const span = document.createElement("span");
      span.textContent = text;
      p.append(ic, span);
      resultNotices.append(p);
    };
    if (info.trimmed) {
      addNotice(
        t(
          `두 목소리를 합치면 약 ${info.rawDurationSec.toFixed(1)}초라서 최대 ${DUO_MAX_SEC}초에서 뒤쪽을 잘랐어요. 목소리 B의 끝부분이 잘렸다면 더 짧게 녹음해 보세요.`,
          `The joined scene was about ${info.rawDurationSec.toFixed(1)}s, so the end was cut at ${DUO_MAX_SEC}s. If Voice B lost its ending, try recording it shorter.`,
        ),
      );
    }
    if (isTooQuiet(duo.result)) {
      addNotice(t("소리가 너무 작아요. 각 목소리의 효과에서 음량을 올리거나 다른 효과를 골라 보세요.", "The sound is very quiet. Raise the volume in Lab or choose another effect for each voice."));
    }

    duoCanvas.setAttribute(
      "aria-label",
      en
        ? `Finished dialogue scene waveform, ${formatSeconds(duo.result.duration, "en")} long. Voice A uses ${info.aLabel}, then a ${DUO_GAP_SEC}s pause, then Voice B uses ${info.bLabel}.`
        : `완성된 대화 장면 파형. 길이 ${formatSeconds(duo.result.duration)}. 목소리 A에는 ${info.aLabel} 효과, ${DUO_GAP_SEC}초 쉼 뒤 목소리 B에는 ${info.bLabel} 효과를 적용했어요.`,
    );
    if (!duoWave) {
      duoWave = new WaveformCanvas(duoCanvas, {
        reducedMotion: () => prefersReducedMotion(store.settings),
        emptyLaneText: t("대화 장면을 합치면 여기에 나타나요", "Join a dialogue scene to see it here"),
      });
    }
    duoWave.setPresetAccent("duo");
    duoWave.setLanes([{ buffer: duo.result, label: t("대화 장면", "Dialogue scene"), accent: true }], animate && !lastRenderHadResult);
    lastRenderHadResult = true;
  };

  const invalidateDuoResult = (): void => {
    if (player.getState().kind === "duo") player.stop();
    store.duo.result = null;
    store.duo.resultInfo = null;
    store.duo.processing = false;
    renderResultPanel();
    updateEstimate();
  };

  const applyEffectChoice = (key: LineKey, value: string): void => {
    const line = lineObject(key);
    if (value === "original") line.effect = { kind: "original" };
    else if (value === "custom") {
      if (line.effect.kind !== "custom") return;
    } else if (isPresetId(value)) {
      line.effect = { kind: "preset", presetId: value };
    } else {
      return;
    }
    updatePreview(key);
    invalidateDuoResult();
    announce(t(`목소리 ${key} 효과를 ‘${effectLabel(line.effect)}’로 바꿨어요. 합치기를 다시 눌러 주세요.`, `Voice ${key} effect changed to “${effectLabel(line.effect)}”. Press Join again.`));
  };

  const handleDuoError = (key: LineKey, error: unknown): void => {
    if (destroyed) return;
    const captureError =
      error instanceof CaptureError
        ? error
        : new CaptureError("unknown", t("마이크를 시작하지 못했어요. 잠시 후 다시 시도하거나 파일을 불러와 보세요.", "Could not start the microphone. Try again shortly or load a file instead."));
    if (captureError.code === "cancelled") return;
    const message =
      captureError.code === "permission"
        ? t("마이크 권한이 거부됐어요. 브라우저 주소창의 마이크 권한을 ‘허용’으로 바꾸거나, ‘파일 불러오기’로 대신해 보세요.", "Microphone permission was denied. Allow it in the address bar or use Load file instead.")
        : captureError.message;
    const session = activeSession;
    activeSession = null;
    activeLine = null;
    activePhase = "idle";
    releaseUnloadGuard();
    if (session) session.cancel();
    setLineError(key, message);
    renderLine(key);
    updateEstimate();
    announce(t(`목소리 ${key} 녹음에 문제가 생겼어요. ${message}`, `There was a problem recording Voice ${key}. ${message}`));
  };

  const handleDuoRecorded = async (key: LineKey, result: CaptureResult): Promise<void> => {
    if (destroyed || decodeBusy[key]) return;
    decodeBusy[key] = true;
    try {
      const prepared = await prepareCaptureResult(getDecodeContext(), result, store.settings.maxRecordSec);
      if (destroyed) return;
      const prev = lineObject(key);
      const nextEffect: DuoLineEffect =
        prev.original === null && prev.effect.kind === "original" && key === "B"
          ? { kind: "preset", presetId: "giant" }
          : prev.effect;
      setLine(key, {
        original: prepared.buffer,
        source: "mic",
        name: undefined,
        effect: nextEffect,
        warnings: prepared.warnings,
      });
      decodeBusy[key] = false;
      activeSession = null;
      activeLine = null;
      activePhase = "idle";
      releaseUnloadGuard();
      setLineError(key, null);
      store.duo.result = null;
      store.duo.resultInfo = null;
      if (player.getState().kind === "duo") player.stop();
      renderLine(key);
      renderResultPanel();
      updateEstimate();
      announce(t(`목소리 ${key} 녹음이 준비됐어요. 효과를 고르고 대화 장면을 합쳐 보세요.`, `Voice ${key} recording is ready. Choose an effect and join the dialogue scene.`));
    } catch (error) {
      if (destroyed) return;
      decodeBusy[key] = false;
      activeSession = null;
      activeLine = null;
      activePhase = "idle";
      releaseUnloadGuard();
      const message = error instanceof Error ? error.message : t("녹음을 읽지 못했어요. 다시 시도해 주세요.", "Could not read the recording. Please try again.");
      setLineError(key, message);
      renderLine(key);
      updateEstimate();
      announce(t(`목소리 ${key} 녹음을 읽지 못했어요. ${message}`, `Could not read the Voice ${key} recording. ${message}`));
    }
  };

  const ensureRecordingPhase = (key: LineKey, session: RecorderSession): void => {
    if (destroyed || activeSession !== session) return;
    if (activePhase === "requesting" && session.isRecording) {
      activePhase = "recording";
      if (!releaseUnload) releaseUnload = acquireUnloadGuard();
      renderLine(key);
      announce(t(`목소리 ${key} 녹음을 시작했어요.`, `Voice ${key} recording started.`));
    }
  };

  const startRecording = async (key: LineKey): Promise<void> => {
    if (destroyed || merging || activeLine) return;
    setLineError(key, null);
    const session = new RecorderSession();
    activeSession = session;
    activeLine = key;
    activePhase = "requesting";
    lastSpokenSecond = -1;
    renderLine(key);
    updateEstimate();
    announce(t(`목소리 ${key} 마이크 권한을 요청하고 있어요.`, `Asking for microphone permission for Voice ${key}.`));

    session
      .start(maxSec, {
        onTick: (elapsed, limit) => {
          if (destroyed || activeSession !== session) return;
          ensureRecordingPhase(key, session);
          if (activePhase !== "recording" && activePhase !== "stopping") return;
          updateDuoTimer(key, elapsed, limit);
          const second = Math.floor(elapsed);
          if (activePhase === "recording" && elapsed < limit && second !== lastSpokenSecond) {
            lastSpokenSecond = second;
            announce(en ? `Recording Voice ${key}${second < 1 ? "" : `, ${second} seconds`}` : second < 1 ? `목소리 ${key} 녹음 중` : `목소리 ${key} 녹음 중 ${second}초`);
          }
          if (elapsed >= limit && activePhase === "recording") {
            releaseUnloadGuard();
            activePhase = "stopping";
            renderLine(key);
            announce(t(`목소리 ${key} 최대 길이에 도달해 녹음을 멈췄어요.`, `Voice ${key} reached the maximum length and stopped.`));
          }
        },
        onLevel: (level) => {
          if (destroyed || activeSession !== session) return;
          if (activePhase === "recording" || activePhase === "requesting") updateDuoMeter(key, level);
        },
        onComplete: (result) => {
          if (activeSession !== session) return;
          void handleDuoRecorded(key, result);
        },
        onError: (error) => {
          if (activeSession !== session) return;
          handleDuoError(key, error);
        },
      })
      .then(() => {
        ensureRecordingPhase(key, session);
      })
      .catch((error: unknown) => {
        if (activeSession !== session) return;
        handleDuoError(key, error);
      });
  };

  const stopActiveRecording = async (): Promise<void> => {
    const session = activeSession;
    const key = activeLine;
    if (!session || !key || activePhase !== "recording") return;
    releaseUnloadGuard();
    activePhase = "stopping";
    renderLine(key);
    announce(t(`목소리 ${key} 녹음을 멈추고 다듬고 있어요.`, `Stopping and preparing the Voice ${key} recording.`));
    try {
      const result = await session.stop();
      if (activeSession !== session) return;
      await handleDuoRecorded(key, result);
    } catch (error) {
      if (activeSession !== session) return;
      handleDuoError(key, error);
    }
  };

  const cancelActiveRecording = (): void => {
    const session = activeSession;
    const key = activeLine;
    activeSession = null;
    activeLine = null;
    activePhase = "idle";
    releaseUnloadGuard();
    if (session) session.cancel();
    if (destroyed) return;
    if (key) {
      renderLine(key);
      updateEstimate();
      announce(t(`목소리 ${key} 녹음을 취소했어요. 마이크를 껐어요.`, `Voice ${key} recording cancelled. Microphone turned off.`));
    }
  };

  const handleFile = async (key: LineKey, file: File): Promise<void> => {
    if (destroyed || merging) return;
    setLineError(key, null);
    fileBusy[key] = true;
    renderLine(key);
    updateEstimate();
    try {
      const prepared = await prepareFileClip(getDecodeContext(), file, maxSec);
      if (destroyed) return;
      const prev = lineObject(key);
      setLine(key, {
        original: prepared.buffer,
        source: "file",
        name: sanitizeFileName(file.name),
        effect: prev.effect,
        warnings: prepared.warnings,
      });
      fileBusy[key] = false;
      setLineError(key, null);
      store.duo.result = null;
      store.duo.resultInfo = null;
      if (player.getState().kind === "duo") player.stop();
      renderLine(key);
      renderResultPanel();
      updateEstimate();
      announce(t(`목소리 ${key} 파일을 불러왔어요. 효과를 고르고 대화 장면을 합쳐 보세요.`, `Voice ${key} file loaded. Choose an effect and join the dialogue scene.`));
    } catch (error) {
      if (destroyed) return;
      fileBusy[key] = false;
      const message =
        error instanceof Error ? error.message : t("파일을 불러오지 못했어요. 다른 오디오 파일로 다시 시도해 주세요.", "Could not load the file. Please try another audio file.");
      setLineError(key, message);
      renderLine(key);
      updateEstimate();
      announce(t(`목소리 ${key} 파일을 불러오지 못했어요. ${message}`, `Could not load the Voice ${key} file. ${message}`));
    }
  };

  const clearLine = async (key: LineKey): Promise<void> => {
    if (anyLineBusy()) return;
    const line = lineObject(key);
    if (!line.original) return;
    const ok = await confirmAction({
      title: t(`목소리 ${key}를 비울까요?`, `Clear Voice ${key}?`),
      message: t("이 줄의 목소리와 합쳐진 대화 장면이 메모리에서 사라져요. 이미 내려받은 WAV 파일은 그대로 남아요.", "This voice and the joined dialogue scene will disappear from memory. WAV files you already downloaded stay on your device."),
      confirmLabel: t(`목소리 ${key} 비우기`, `Clear Voice ${key}`),
      cancelLabel: t("취소", "Cancel"),
      tone: "danger",
    });
    if (!ok || destroyed) return;
    setLine(key, {
      original: null,
      source: null,
      name: undefined,
      effect: defaultEffect(key),
      warnings: [],
    });
    setLineError(key, null);
    invalidateDuoResult();
    renderLine(key);
    announce(t(`목소리 ${key}를 비웠어요.`, `Voice ${key} cleared.`));
  };

  const resetAll = async (): Promise<void> => {
    const anyClips = Boolean(store.duo.lineA.original || store.duo.lineB.original || store.duo.result);
    if (!anyClips) {
      showToast(t("비울 목소리가 아직 없어요.", "There are no voices to clear yet."), "info", 2400);
      return;
    }
    const ok = await confirmAction({
      title: t("대화 장면을 처음부터 다시 만들까요?", "Start the dialogue scene over?"),
      message: t("목소리 A·B와 합친 대화 장면이 메모리에서 모두 사라져요. 이미 내려받은 WAV 파일은 그대로 남아요.", "Voice A, Voice B and the joined scene will all disappear from memory. WAV files you already downloaded stay on your device."),
      confirmLabel: t("모두 비우기", "Clear all"),
      cancelLabel: t("취소", "Cancel"),
      tone: "danger",
    });
    if (!ok || destroyed) return;
    if (activeSession) {
      const session = activeSession;
      activeSession = null;
      activeLine = null;
      activePhase = "idle";
      releaseUnloadGuard();
      session.cancel();
    }
    merging = false;
    mergeToken += 1;
    fileBusy.A = false;
    fileBusy.B = false;
    decodeBusy.A = false;
    decodeBusy.B = false;
    store.resetDuo();
    setLineError("A", null);
    setLineError("B", null);
    renderLine("A");
    renderLine("B");
    renderResultPanel();
    updateEstimate();
    announce(t("대화 장면을 모두 비웠어요.", "Dialogue scene cleared."));
  };

  const mergeScene = async (): Promise<void> => {
    if (destroyed || merging) return;
    const a = lineObject("A");
    const b = lineObject("B");
    if (!a.original || !b.original) return;
    merging = true;
    const token = ++mergeToken;
    store.duo.processing = true;
    player.stop();
    updateEstimate();
    setLineControlsDisabled(true);
    try {
      const renderLineBuffer = async (line: DuoLine): Promise<AudioBuffer> => {
        const params = effectParams(line.effect);
        if (!params) return line.original as AudioBuffer;
        return applyParams(line.original as AudioBuffer, params, 44100, { autoLevel: store.settings.autoLevel });
      };
      // Rendering both lines sequentially keeps memory use low on phones.
      const renderedA = await renderLineBuffer(a);
      const renderedB = await renderLineBuffer(b);
      if (token !== mergeToken || destroyed) return;
      const combined = concatBuffers([renderedA, renderedB], {
        gapSec: DUO_GAP_SEC,
        maxSec: DUO_MAX_SEC,
        sampleRate: 44100,
      });
      if (token !== mergeToken || destroyed) return;
      store.duo.result = combined.buffer as AudioBuffer;
      store.duo.resultInfo = {
        rawDurationSec: combined.rawDurationSec,
        durationSec: combined.durationSec,
        trimmed: combined.trimmed,
        aLabel: effectLabel(a.effect),
        bLabel: effectLabel(b.effect),
      };
      store.duo.processing = false;
      merging = false;
      setLineControlsDisabled(false);
      renderResultPanel(true);
      updateEstimate();
      const message = en
        ? combined.trimmed
          ? `Dialogue scene ready. It exceeded ${DUO_MAX_SEC} seconds, so the end was trimmed.`
          : `Dialogue scene ready. Length is ${formatSeconds(combined.durationSec, "en")}.`
        : combined.trimmed
          ? `대화 장면이 완성됐어요. ${DUO_MAX_SEC}초를 넘어 뒤쪽을 잘랐어요.`
          : `대화 장면이 완성됐어요. 길이는 ${formatSeconds(combined.durationSec)}이에요.`;
      announce(message);
      const reduced = prefersReducedMotion(store.settings);
      resultTitle.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      resultTitle.focus({ preventScroll: true });
    } catch (error) {
      if (token !== mergeToken || destroyed) return;
      store.duo.processing = false;
      merging = false;
      setLineControlsDisabled(false);
      updateEstimate();
      const message = error instanceof Error && error.message ? error.message : t(EFFECT_ERROR_MESSAGE, "Something went wrong while applying the effect. Please try again.");
      showToast(message, "error", 6000);
    }
  };

  for (const key of ["A", "B"] as LineKey[]) {
    fileInputs[key].addEventListener("change", () => {
      const file = fileInputs[key].files && fileInputs[key].files[0];
      fileInputs[key].value = "";
      if (file) void handleFile(key, file);
    });
  }

  mergeBtn.addEventListener("click", () => {
    void mergeScene();
  });
  qs<HTMLButtonElement>(el, "#duo-reset-all").addEventListener("click", () => {
    void resetAll();
  });

  playBtn.addEventListener("click", () => {
    const result = store.duo.result;
    if (!result) return;
    const state = player.getState();
    if (state.playing && state.kind === "duo") player.stop();
    else player.playDuo(result);
  });

  downloadBtn.addEventListener("click", () => {
    const result = store.duo.result;
    if (!result) return;
    const filename = buildWavFilename("duo");
    downloadWav(result, filename);
    showToast(t(`대화 장면 WAV를 만들었어요: ${filename}`, `Dialogue scene WAV created: ${filename}`), "success", 5200);
  });

  const unsubscribePlayer = player.subscribe((state) => {
    if (destroyed) return;
    const playing = state.playing && state.kind === "duo";
    playBtn.classList.toggle("is-active", playing);
    playBtn.setAttribute("aria-pressed", playing ? "true" : "false");
    playStatus.classList.toggle("is-playing", playing);
    const statusText = playing ? t("재생 중: 대화 장면", "Playing: dialogue scene") : t("아직 재생하지 않았어요", "Not playing yet");
    if (statusText !== lastPlayStatus) {
      lastPlayStatus = statusText;
      playStatus.textContent = statusText;
    }
    if (playing) {
      playProgress.max = Math.max(0.1, state.durationSec);
      playProgress.value = Math.min(state.durationSec, state.positionSec);
      playTime.textContent = `${formatPlaybackTime(state.positionSec)} / ${formatPlaybackTime(state.durationSec)}`;
    } else {
      playProgress.max = 1;
      playProgress.value = 0;
      playTime.textContent = "0:00 / 0:00";
    }
  });

  const onSettings = (): void => {
    if (store.duo.result) renderResultPanel(false);
  };
  window.addEventListener(SETTINGS_CHANGED_EVENT, onSettings);

  const onPageHide = (): void => {
    if (activeSession) {
      const session = activeSession;
      activeSession = null;
      activeLine = null;
      activePhase = "idle";
      releaseUnloadGuard();
      session.cancel();
    }
  };
  window.addEventListener("pagehide", onPageHide);

  renderLine("A");
  renderLine("B");
  renderResultPanel(false);
  updateEstimate();

  return {
    el,
    destroy() {
      destroyed = true;
      mergeToken += 1;
      merging = false;
      store.duo.processing = false;
      if (activeSession) {
        const session = activeSession;
        activeSession = null;
        activeLine = null;
        activePhase = "idle";
        releaseUnloadGuard();
        session.cancel();
      }
      releaseUnloadGuard();
      unsubscribePlayer();
      window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettings);
      window.removeEventListener("pagehide", onPageHide);
      if (player.getState().kind === "duo") player.stop();
      duoWave?.destroy();
      duoWave = null;
    },
  };
}
