import { acquireUnloadGuard } from "../app/actions";
import { SETTINGS_CHANGED_EVENT } from "../app/events";
import { prefersReducedMotion, store, STORY_SLOT_COUNT } from "../app/store";
import {
  CaptureError,
  LEVEL_BAR_COUNT,
  RecorderSession,
  type CaptureResult,
  type LevelInfo,
} from "../audio/capture";
import { getDecodeContext } from "../audio/decode-context";
import {
  FileNeedsRangeError,
  prepareCaptureResult,
  prepareFileClip,
  prepareLongFileClip,
  probeAudioDuration,
} from "../audio/decode";
import { downloadBlob, downloadWav } from "../audio/download";
import { EFFECT_ERROR_MESSAGE, applyParams } from "../audio/effects";
import { player, type PlaybackState } from "../audio/player";
import { concatBuffers } from "../domain/concat";
import { buildWavFilename, formatClock, formatDuration, formatFileStamp, formatPlaybackTime, sanitizeFileName } from "../domain/format";
import { CORE_PRESETS, EXTRA_PRESETS, getPreset, isPresetId, presetLabel } from "../domain/presets";
import {
  STORY_AMBIENCES,
  STORY_DEFAULT_GAP_MS,
  STORY_MAX_GAP_MS,
  STORY_MAX_SEC,
  STORY_MIN_GAP_MS,
  ambienceLabel,
  buildStorySrt,
  mixAmbienceIntoBuffer,
  planStoryTimings,
} from "../domain/story";
import type { DuoLineEffect, EffectParams, StoryAmbience, StorySlot } from "../domain/types";
import { getLanguage } from "../i18n";
import { confirmAction, pickLongFileRange } from "./dialogs";
import { escapeHtml, qs, qsa } from "./dom";
import { icon } from "./icons";
import { showToast } from "./toast";
import type { View } from "./view";
import { WaveformCanvas } from "./waveform-view";

type RecPhase = "idle" | "requesting" | "recording" | "stopping";

function effectParams(effect: DuoLineEffect): EffectParams | null {
  if (effect.kind === "original") return null;
  if (effect.kind === "preset") return getPreset(effect.presetId).params;
  return effect.params;
}

function effectValue(effect: DuoLineEffect): string {
  if (effect.kind === "original") return "original";
  if (effect.kind === "preset") return effect.presetId;
  return "custom";
}

export function renderStoryView(): View {
  const el = document.createElement("div");
  el.className = "view story-view";
  const language = getLanguage();
  const en = language === "en";
  const t = (ko: string, english: string): string => (en ? english : ko);
  const maxSec = store.settings.maxRecordSec;
  const story = store.story;

  const effectLabel = (effect: DuoLineEffect): string => {
    if (effect.kind === "original") return t("원래 목소리", "Original voice");
    if (effect.kind === "preset") return presetLabel(getPreset(effect.presetId), language);
    return t("실험실 설정", "Lab recipe");
  };

  const effectOptionsHtml = (effect: DuoLineEffect): string => {
    const selected = effectValue(effect);
    const opt = (value: string, label: string): string =>
      `<option value="${value}"${value === selected ? " selected" : ""}>${escapeHtml(label)}</option>`;
    return `
      ${opt("original", t("원래 목소리 (효과 없음)", "Original voice (no effect)"))}
      <optgroup label="${t("기본 변신", "Core effects")}">
        ${CORE_PRESETS.map((preset) => opt(preset.id, presetLabel(preset, language))).join("")}
      </optgroup>
      <optgroup label="${t("더 많은 변신", "More effects")}">
        ${EXTRA_PRESETS.map((preset) => opt(preset.id, presetLabel(preset, language))).join("")}
      </optgroup>
      ${effect.kind === "custom" ? opt("custom", t("실험실 설정 (직접 조절)", "Lab recipe (custom)")) : ""}
    `;
  };

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="#/duo">${icon("arrow-left", 16)} ${t("대화 장면", "Dialogue scene")}</a>
      <span class="step-tag">STEP 05 · STORY BOARD</span>
    </div>

    <header class="page-head">
      <p class="eyebrow">FOUR VOICES, ONE SCENE</p>
      <h1>${t("네 목소리로 이야기 장면을 만들어요", "Tell a story with four voices")}</h1>
      <p>${t(
        `슬롯마다 목소리를 녹음하거나 파일로 불러오고, 효과와 자막을 붙인 뒤 배경음과 함께 하나의 장면으로 합쳐요. 장면은 최대 ${STORY_MAX_SEC}초이며 이 기기 메모리에서만 처리돼요.`,
        `Record or load a voice for each slot, add an effect and a subtitle, then join them with background ambience. Scenes are up to ${STORY_MAX_SEC} seconds and stay in this device's memory only.`,
      )}</p>
    </header>

    <section class="panel story-settings" aria-labelledby="story-settings-title">
      <header class="panel-head panel-head--stack">
        <div>
          <p class="eyebrow">SCENE SETTINGS</p>
          <h2 id="story-settings-title" class="panel-title panel-title--small">${t("장면 설정", "Scene settings")}</h2>
        </div>
      </header>
      <div class="story-settings__grid">
        <label class="note-field" for="story-title">
          <span>${t("장면 제목 (선택)", "Scene title (optional)")}</span>
          <input type="text" id="story-title" class="text-input" maxlength="50" autocomplete="off" placeholder="${t("예: 숲속 라디오 방송", "e.g. Forest radio show")}" value="${escapeHtml(story.title)}" />
        </label>
        <label class="note-field" for="story-ambience">
          <span>${t("배경음 (합성)", "Background ambience (synthesized)")}</span>
          <select id="story-ambience" class="select-input">
            ${STORY_AMBIENCES.map((item) => `<option value="${item.id}"${item.id === story.ambience ? " selected" : ""}>${escapeHtml(en ? item.en : item.ko)}</option>`).join("")}
          </select>
        </label>
        <label class="note-field story-gap-field" for="story-gap">
          <span>${t("슬롯 사이 간격", "Gap between slots")} <output id="story-gap-out" for="story-gap">${(story.gapMs / 1000).toFixed(1)}s</output></span>
          <input type="range" id="story-gap" class="range-input" min="${STORY_MIN_GAP_MS}" max="${STORY_MAX_GAP_MS}" step="100" value="${story.gapMs}" />
        </label>
      </div>
    </section>

    <div class="story-slots" id="story-slots">
      ${story.slots
        .map(
          (_, index) => `
        <section class="panel duo-line story-slot" data-slot="${index}" aria-labelledby="story-slot-title-${index}">
          <header class="duo-line__head">
            <div class="duo-line__identity">
              <span class="duo-line__badge" aria-hidden="true">${index + 1}</span>
              <div>
                <p class="eyebrow">${t("장면", "SCENE")} ${index + 1}</p>
                <h2 id="story-slot-title-${index}" class="panel-title">${t("목소리", "Voice")} ${index + 1}</h2>
              </div>
            </div>
            <div class="duo-line__head-actions" data-story-head-actions="${index}"></div>
          </header>
          <div class="duo-line__body" id="story-body-${index}"></div>
          <input type="file" id="story-file-${index}" class="visually-hidden" accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac,.webm" tabindex="-1" aria-hidden="true" />
          <p class="duo-line__error" id="story-error-${index}" role="alert" hidden></p>
        </section>`,
        )
        .join("")}
    </div>

    <section class="panel story-merge-panel" aria-labelledby="story-merge-title">
      <div class="story-merge__copy">
        <p class="eyebrow">JOIN &amp; EXPORT</p>
        <h2 id="story-merge-title" class="panel-title">${t("장면 합치기", "Join the scene")}</h2>
        <p class="duo-merge__desc">${t(
          "준비된 슬롯을 순서대로 이어 붙이고 간격과 배경음을 더해요. 각 슬롯에 고른 효과가 먼저 적용돼요.",
          "Join the ready slots in order, adding gaps and ambience. Each slot's chosen effect is applied first.",
        )}</p>
        <p class="duo-estimate" id="story-estimate">
          <span class="duo-estimate__label">${t("예상 길이", "Estimated length")}</span>
          <strong id="story-estimate-value">${t("목소리를 하나 이상 준비하면 알려 드려요", "Shown once at least one voice is ready")}</strong>
        </p>
        <div class="story-merge__actions">
          <button type="button" class="btn btn--primary btn--hero" id="story-merge-btn" disabled>
            ${icon("sparkle", 20)}<span>${t("장면 합치기", "Join the scene")}</span>
          </button>
          <button type="button" class="btn btn--ghost" id="story-reset-all">${icon("reset", 17)} ${t("처음부터 다시", "Start over")}</button>
        </div>
        <p class="processing-line" id="story-merge-processing" hidden><span class="spinner" aria-hidden="true"></span> ${t("효과를 입히고 장면을 합치는 중…", "Applying effects and joining the scene…")}</p>
        <p class="field-hint">${icon("lock", 14)} ${t("장면도 메모리에만 있어요. WAV·자막 파일은 내려받기를 누를 때만 만들어져요.", "The scene stays in memory only. WAV and subtitle files are created only when you press download.")}</p>
      </div>

      <div class="story-result" id="story-result-panel" aria-labelledby="story-result-title">
        <div class="story-result__head">
          <div>
            <p class="eyebrow">FINISHED SCENE</p>
            <h2 id="story-result-title" class="panel-title" tabindex="-1">${t("완성된 스토리 장면", "Finished story scene")}</h2>
          </div>
        </div>
        <div id="story-result-empty" class="duo-result-empty">
          <span class="duo-result-empty__icon">${icon("book", 28)}</span>
          <p><strong>${t("아직 합친 장면이 없어요.", "No joined scene yet.")}</strong></p>
          <p>${t("슬롯에 목소리를 준비하고 ‘장면 합치기’를 눌러 주세요.", "Prepare voices in the slots and press Join the scene.")}</p>
        </div>
        <div id="story-result-content" hidden>
          <p class="duo-result__meta" id="story-result-meta"></p>
          <div class="notice-stack" id="story-result-notices"></div>
          <div class="wave-canvas-wrap duo-wave-wrap">
            <canvas id="story-canvas" class="wave-canvas duo-wave-canvas" data-accent="duo" role="img" aria-label="${t("완성된 스토리 장면 파형", "Finished story scene waveform")}"></canvas>
          </div>
          <p class="visual-only-note" role="note">${icon("headphones", 17)} <span>${t(
            "시각 비교 모드가 켜져 있어 소리를 재생하지 않아요. 완성된 파형과 길이를 확인하고 WAV로 저장할 수 있어요.",
            "Visual-only mode is on, so no sound is played. Check the finished waveform and length; saving WAV still works.",
          )}</span></p>
          <div class="duo-result__transport">
            <button type="button" class="btn btn--primary duo-play-btn story-play-btn" id="story-play" aria-pressed="false">${icon("play", 18)}<span>${t("장면 듣기", "Play scene")}</span></button>
            <button type="button" class="btn btn--secondary" id="story-download-wav">${icon("download", 18)}<span>${t("WAV 내려받기", "Download WAV")}</span></button>
            <button type="button" class="btn btn--ghost" id="story-download-srt">${icon("download", 18)}<span>${t("자막(.srt) 내려받기", "Download subtitles (.srt)")}</span></button>
          </div>
          <div class="transport-progress">
            <progress id="story-play-progress" max="1" value="0" aria-label="${t("장면 재생 진행률", "Scene playback progress")}"></progress>
            <span id="story-play-time" class="transport-time" aria-hidden="true">0:00 / 0:00</span>
          </div>
          <p class="duo-play-status" id="story-play-status" role="status" aria-live="polite">${t("아직 재생하지 않았어요", "Not playing yet")}</p>
          <ol class="story-script" id="story-script" aria-label="${t("장면 대사 목록", "Scene script")}"></ol>
        </div>
      </div>
    </section>

    <p class="visually-hidden" id="story-live" role="status" aria-live="polite" aria-atomic="true"></p>
  `;

  const live = qs<HTMLElement>(el, "#story-live");
  const mergeBtn = qs<HTMLButtonElement>(el, "#story-merge-btn");
  const mergeProcessing = qs<HTMLElement>(el, "#story-merge-processing");
  const estimateValue = qs<HTMLElement>(el, "#story-estimate-value");
  const resultEmpty = qs<HTMLElement>(el, "#story-result-empty");
  const resultContent = qs<HTMLElement>(el, "#story-result-content");
  const resultMeta = qs<HTMLElement>(el, "#story-result-meta");
  const resultNotices = qs<HTMLElement>(el, "#story-result-notices");
  const resultTitle = qs<HTMLElement>(el, "#story-result-title");
  const canvas = qs<HTMLCanvasElement>(el, "#story-canvas");
  const scriptList = qs<HTMLOListElement>(el, "#story-script");
  const playBtn = qs<HTMLButtonElement>(el, "#story-play");
  const downloadWavBtn = qs<HTMLButtonElement>(el, "#story-download-wav");
  const downloadSrtBtn = qs<HTMLButtonElement>(el, "#story-download-srt");
  const playProgress = qs<HTMLProgressElement>(el, "#story-play-progress");
  const playTime = qs<HTMLElement>(el, "#story-play-time");
  const playStatus = qs<HTMLElement>(el, "#story-play-status");
  const titleInput = qs<HTMLInputElement>(el, "#story-title");
  const ambienceSelect = qs<HTMLSelectElement>(el, "#story-ambience");
  const gapInput = qs<HTMLInputElement>(el, "#story-gap");
  const gapOut = qs<HTMLOutputElement>(el, "#story-gap-out");
  const fileInputs = Array.from({ length: STORY_SLOT_COUNT }, (_, index) => qs<HTMLInputElement>(el, `#story-file-${index}`));

  const lineErrors: Array<string | null> = Array.from({ length: STORY_SLOT_COUNT }, () => null);
  const levelAnnouncement: Array<{ category: string; at: number }> = Array.from({ length: STORY_SLOT_COUNT }, () => ({
    category: "",
    at: 0,
  }));
  const fileBusy: boolean[] = Array.from({ length: STORY_SLOT_COUNT }, () => false);
  const decodeBusy: boolean[] = Array.from({ length: STORY_SLOT_COUNT }, () => false);
  let activeSession: RecorderSession | null = null;
  let activeSlot: number | null = null;
  let activePhase: RecPhase = "idle";
  let releaseUnload: (() => void) | null = null;
  let lastSpokenSecond = -1;
  let merging = false;
  let mergeToken = 0;
  let destroyed = false;
  let storyWave: WaveformCanvas | null = null;
  let lastPlayStatus = "";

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

  const readySlots = (): StorySlot[] => store.story.slots.filter((slot) => Boolean(slot.original));

  const anyBusy = (): boolean =>
    activeSlot !== null || fileBusy.some(Boolean) || decodeBusy.some(Boolean) || merging;

  const setSlotError = (index: number, message: string | null): void => {
    lineErrors[index] = message;
    const errorEl = qs<HTMLElement>(el, `#story-error-${index}`);
    if (message) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  };

  const setControlsDisabled = (disabled: boolean): void => {
    el.querySelectorAll<HTMLSelectElement | HTMLInputElement | HTMLButtonElement>(
      ".story-slot select, .story-slot input[type='text'], .story-slot button, .story-settings input, .story-settings select, #story-reset-all",
    ).forEach((control) => {
      control.disabled = disabled;
    });
  };

  const invalidateResult = (): void => {
    if (player.getState().kind === "story") player.stop();
    store.story.result = null;
    store.story.resultInfo = null;
    store.story.processing = false;
    renderResultPanel();
    updateEstimate();
  };

  const renderHeadActions = (index: number): void => {
    const box = qs<HTMLElement>(el, `[data-story-head-actions="${index}"]`);
    const slot = store.story.slots[index];
    if (activeSlot === index || fileBusy[index] || decodeBusy[index] || !slot.original) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = `<button type="button" class="btn btn--ghost btn--tiny" data-story-clear="${index}" aria-label="${t(`장면 ${index + 1} 비우기`, `Clear scene ${index + 1}`)}">${icon("trash", 15)} ${t("비우기", "Clear")}</button>`;
    box.querySelector<HTMLButtonElement>("[data-story-clear]")?.addEventListener("click", () => {
      if (anyBusy()) return;
      slot.original = null;
      slot.source = null;
      slot.name = undefined;
      slot.effect = { kind: "original" };
      slot.subtitle = "";
      slot.warnings = [];
      setSlotError(index, null);
      invalidateResult();
      renderSlot(index);
      announce(t(`장면 ${index + 1}을 비웠어요.`, `Scene ${index + 1} cleared.`));
    });
  };

  const renderSlot = (index: number): void => {
    const body = qs<HTMLElement>(el, `#story-body-${index}`);
    const slot = store.story.slots[index];
    renderHeadActions(index);

    if (activeSlot === index) {
      if (activePhase === "requesting") {
        body.innerHTML = `
          <div class="duo-record-state" data-rec-phase="requesting">
            <span class="spinner" aria-hidden="true"></span>
            <h3>${t("마이크 권한을 요청하고 있어요", "Asking for microphone permission")}</h3>
            <p>${t("브라우저 위쪽 안내에서 ‘허용’을 누르면 녹음이 시작돼요. 허용 전에는 아무것도 녹음되지 않아요.", "Press Allow in the browser prompt to start recording. Nothing is recorded before you allow it.")}</p>
            <button type="button" class="btn btn--ghost" id="story-cancel-${index}">${icon("x", 16)} ${t("취소", "Cancel")}</button>
          </div>`;
        body.querySelector<HTMLButtonElement>(`#story-cancel-${index}`)?.addEventListener("click", () => cancelActiveRecording());
      } else if (activePhase === "recording") {
        body.innerHTML = `
          <div class="duo-record-state duo-record-state--live" data-rec-phase="recording">
            <div class="duo-record-top">
              <p class="record-state"><span class="rec-dot" aria-hidden="true"></span><span>${t("녹음 중", "Recording")}</span></p>
              <p class="duo-timer" id="story-timer-${index}">0:00.0 / ${formatClock(maxSec)}</p>
            </div>
            <div class="level-panel level-panel--compact" aria-label="${t(`장면 ${index + 1} 입력 레벨`, `Scene ${index + 1} input level`)}">
              <div class="level-bars" id="story-level-${index}" aria-hidden="true">
                ${Array.from({ length: LEVEL_BAR_COUNT }, () => `<span class="level-bar"></span>`).join("")}
              </div>
              <div class="level-readout">
                <span class="level-readout__label" id="story-level-label-${index}">${t("입력 레벨: 기다리는 중", "Input level: waiting")}</span>
                <span class="level-readout__db" id="story-level-db-${index}">-- dB</span>
              </div>
            </div>
            <progress class="record-progress" id="story-progress-${index}" max="${maxSec}" value="0" aria-label="${t(`장면 ${index + 1} 녹음 진행률`, `Scene ${index + 1} recording progress`)}"></progress>
            <p class="field-hint">${t(`마이크 가까이에서 또박또박 말해 보세요. 최대 ${maxSec}초가 되면 저절로 멈춰요.`, `Speak clearly near the microphone. Recording stops automatically at ${maxSec} seconds.`)}</p>
            <p class="visually-hidden" id="story-level-live-${index}" aria-live="polite" aria-atomic="true"></p>
            <div class="record-action-row record-action-row--center">
              <button type="button" class="btn btn--recording" id="story-stop-${index}">${icon("stop", 18)} ${t("녹음 정지", "Stop recording")}</button>
              <button type="button" class="btn btn--ghost" id="story-cancel-${index}">${icon("trash", 16)} ${t("취소", "Cancel")}</button>
            </div>
          </div>`;
        body.querySelector<HTMLButtonElement>(`#story-stop-${index}`)?.addEventListener("click", () => {
          void stopActiveRecording();
        });
        body.querySelector<HTMLButtonElement>(`#story-cancel-${index}`)?.addEventListener("click", () => cancelActiveRecording());
      } else {
        body.innerHTML = `
          <div class="duo-record-state" data-rec-phase="stopping">
            <span class="spinner" aria-hidden="true"></span>
            <h3>${t("장면을 준비하고 있어요…", "Preparing the scene…")}</h3>
            <p>${t("녹음을 다듬고 있어요.", "Tidying up the recording.")}</p>
          </div>`;
      }
      setSlotError(index, null);
      return;
    }

    if (fileBusy[index] || decodeBusy[index]) {
      body.innerHTML = `
        <div class="duo-record-state" data-rec-phase="file">
          <span class="spinner" aria-hidden="true"></span>
          <h3>${t(`장면 ${index + 1}을 준비하고 있어요…`, `Preparing scene ${index + 1}…`)}</h3>
          <p>${t(`오디오를 이 기기 안에서만 읽고 최대 ${maxSec}초에 맞춰 준비하고 있어요.`, `Reading audio only on this device and preparing up to ${maxSec} seconds.`)}</p>
        </div>`;
      return;
    }

    if (!slot.original) {
      body.innerHTML = `
        <div class="duo-empty">
          <span class="duo-empty__icon">${icon("mic", 28)}</span>
          <p><strong>${t(`아직 장면 ${index + 1}의 목소리가 없어요.`, `No voice for scene ${index + 1} yet.`)}</strong></p>
          <p>${t(`최대 ${maxSec}초까지 녹음하거나 오디오 파일을 불러오세요.`, `Record up to ${maxSec} seconds or load an audio file.`)}</p>
          <div class="record-action-row record-action-row--center">
            <button type="button" class="btn btn--primary" id="story-rec-${index}">${icon("mic", 18)} ${t("녹음하기", "Record")}</button>
            <button type="button" class="btn btn--secondary" id="story-upload-${index}">${icon("upload", 18)} ${t("파일 불러오기", "Load file")}</button>
          </div>
        </div>`;
      body.querySelector<HTMLButtonElement>(`#story-rec-${index}`)?.addEventListener("click", () => {
        void startRecording(index);
      });
      body.querySelector<HTMLButtonElement>(`#story-upload-${index}`)?.addEventListener("click", () => {
        if (anyBusy()) return;
        setSlotError(index, null);
        fileInputs[index].value = "";
        fileInputs[index].click();
      });
      setSlotError(index, lineErrors[index]);
      return;
    }

    body.innerHTML = `
      <div class="duo-ready story-ready">
        <div class="story-ready__meta">
          <span class="duo-ready__source">${icon(slot.source === "file" ? "folder" : "mic", 17)} ${slot.source === "file" ? t("파일에서 불러옴", "Loaded from file") : t("마이크로 녹음", "Recorded with mic")}</span>
          <strong class="duo-ready__duration">${formatDuration(slot.original.duration)}</strong>
          <span class="duo-ready__name" id="story-name-${index}"></span>
        </div>
        <div class="story-ready__fields">
          <label class="note-field" for="story-effect-${index}">
            <span>${t("효과", "Effect")}</span>
            <select id="story-effect-${index}" class="select-input">${effectOptionsHtml(slot.effect)}</select>
          </label>
          <label class="note-field" for="story-subtitle-${index}">
            <span>${t("자막·대사 (선택)", "Subtitle / line (optional)")}</span>
            <input type="text" id="story-subtitle-${index}" class="text-input" maxlength="120" autocomplete="off" placeholder="${t("예: 안녕! 오늘 날씨가 좋아.", "e.g. Hi! Nice weather today.")}" value="${escapeHtml(slot.subtitle)}" />
          </label>
        </div>
        <div class="record-action-row duo-ready__actions">
          <button type="button" class="btn btn--secondary btn--small" id="story-rerecord-${index}">${icon("mic", 16)} ${t("다시 녹음", "Record again")}</button>
          <button type="button" class="btn btn--ghost btn--small" id="story-reupload-${index}">${icon("upload", 16)} ${t("파일 바꾸기", "Change file")}</button>
        </div>
      </div>`;
    const nameEl = body.querySelector<HTMLElement>(`#story-name-${index}`);
    if (nameEl) nameEl.textContent = slot.source === "file" && slot.name ? `· ${slot.name}` : "";
    body.querySelector<HTMLSelectElement>(`#story-effect-${index}`)?.addEventListener("change", (event) => {
      if (anyBusy()) return;
      const value = (event.target as HTMLSelectElement).value;
      if (value === "original") slot.effect = { kind: "original" };
      else if (value === "custom") {
        /* unchanged */
      } else if (isPresetId(value)) slot.effect = { kind: "preset", presetId: value };
      else return;
      invalidateResult();
      announce(t(`장면 ${index + 1} 효과를 ‘${effectLabel(slot.effect)}’로 바꿨어요.`, `Scene ${index + 1} effect changed to “${effectLabel(slot.effect)}”.`));
    });
    body.querySelector<HTMLInputElement>(`#story-subtitle-${index}`)?.addEventListener("input", (event) => {
      slot.subtitle = (event.target as HTMLInputElement).value.slice(0, 120);
      renderScript();
    });
    body.querySelector<HTMLButtonElement>(`#story-rerecord-${index}`)?.addEventListener("click", () => {
      void startRecording(index);
    });
    body.querySelector<HTMLButtonElement>(`#story-reupload-${index}`)?.addEventListener("click", () => {
      if (anyBusy()) return;
      setSlotError(index, null);
      fileInputs[index].value = "";
      fileInputs[index].click();
    });
    setSlotError(index, lineErrors[index]);
  };

  const updateEstimate = (): void => {
    const slots = readySlots();
    const durations = slots.map((slot) => slot.original!.duration);
    const gapSec = store.story.gapMs / 1000;
    const rawTotal = durations.reduce((sum, d) => sum + d, 0) + Math.max(0, slots.length - 1) * gapSec;
    const over = rawTotal > STORY_MAX_SEC + 1e-6;
    const canMerge = slots.length > 0 && !anyBusy();
    estimateValue.textContent =
      slots.length === 0
        ? t("목소리를 하나 이상 준비하면 알려 드려요", "Shown once at least one voice is ready")
        : en
          ? `About ${Math.min(STORY_MAX_SEC, rawTotal).toFixed(1)}s${over ? ` · cut at ${STORY_MAX_SEC}s` : ""}`
          : `약 ${Math.min(STORY_MAX_SEC, rawTotal).toFixed(1)}초${over ? ` · ${STORY_MAX_SEC}초에서 뒤쪽이 잘려요` : ""}`;
    mergeBtn.disabled = !canMerge;
    mergeBtn.setAttribute("aria-disabled", canMerge ? "false" : "true");
    mergeBtn.classList.toggle("is-busy", merging);
    mergeProcessing.hidden = !merging;
    gapOut.textContent = `${(store.story.gapMs / 1000).toFixed(1)}s`;
  };

  const flatTimings = () => {
    const info = store.story.resultInfo;
    if (!info) return [];
    return info.timings.map((timing) => ({
      ...timing,
      subtitle: store.story.slots[timing.index]?.subtitle ?? timing.subtitle,
    }));
  };

  const renderScript = (): void => {
    const info = store.story.resultInfo;
    if (!info) {
      scriptList.innerHTML = "";
      return;
    }
    const timings = flatTimings();
    scriptList.innerHTML = timings
      .map((timing) => {
        const slot = store.story.slots[timing.index];
        const label = slot?.original ? formatDuration(slot.original.duration) : "";
        const text = timing.subtitle.trim();
        return `<li><span class="story-script__time">${formatClock(timing.startSec)}–${formatClock(timing.endSec)}</span><span class="story-script__line">${escapeHtml(text || t("(자막 없음)", "(no subtitle)"))}</span><span class="story-script__meta">${t("장면", "Scene")} ${timing.index + 1}${label ? ` · ${label}` : ""}</span></li>`;
      })
      .join("");
    const hasSubtitle = timings.some((timing) => timing.subtitle.trim().length > 0);
    downloadSrtBtn.disabled = !hasSubtitle;
  };

  const renderResultPanel = (animate = false): void => {
    const result = store.story.result;
    const info = store.story.resultInfo;
    const hasResult = Boolean(result && info);
    resultEmpty.hidden = hasResult;
    resultContent.hidden = !hasResult;
    resultNotices.replaceChildren();
    if (!hasResult || !result || !info) {
      playBtn.classList.remove("is-active");
      playBtn.setAttribute("aria-pressed", "false");
      playProgress.max = 1;
      playProgress.value = 0;
      playTime.textContent = "0:00 / 0:00";
      playStatus.textContent = t("아직 재생하지 않았어요", "Not playing yet");
      lastPlayStatus = playStatus.textContent;
      scriptList.innerHTML = "";
      return;
    }
    const titleText = store.story.title.trim() || t("제목 없는 장면", "Untitled scene");
    resultMeta.textContent = `${titleText} · ${t("총", "total")} ${formatDuration(result.duration)} · ${ambienceLabel(store.story.ambience, language)} · ${readySlots().length}${t("개 슬롯", " slots")}`;
    if (info.trimmed) {
      const notice = document.createElement("p");
      notice.className = "notice notice--warn";
      notice.innerHTML = `<span class="notice__icon">${icon("info", 16)}</span><span></span>`;
      notice.querySelector("span:last-child")!.textContent = t(
        `장면이 ${info.rawDurationSec.toFixed(1)}초라서 최대 ${STORY_MAX_SEC}초에서 뒤쪽을 잘랐어요.`,
        `The scene was ${info.rawDurationSec.toFixed(1)}s, so the end was cut at ${STORY_MAX_SEC}s.`,
      );
      resultNotices.append(notice);
    }
    canvas.setAttribute(
      "aria-label",
      en
        ? `Finished story scene waveform, ${formatDuration(result.duration)} long.`
        : `완성된 스토리 장면 파형. 길이 ${formatDuration(result.duration)}.`,
    );
    if (!storyWave) {
      storyWave = new WaveformCanvas(canvas, {
        reducedMotion: () => prefersReducedMotion(store.settings),
        emptyLaneText: t("장면을 합치면 여기에 나타나요", "Join a scene to see it here"),
      });
    }
    storyWave.setPresetAccent("duo");
    storyWave.setLanes([{ buffer: result, label: t("스토리 장면", "Story scene"), accent: true }], animate);
    renderScript();
  };

  const updateTimer = (index: number, elapsed: number, limit: number): void => {
    const timerEl = el.querySelector<HTMLElement>(`#story-timer-${index}`);
    if (timerEl) timerEl.textContent = `${formatDuration(Math.min(limit, elapsed))} / ${formatClock(limit)}`;
    const progress = el.querySelector<HTMLProgressElement>(`#story-progress-${index}`);
    if (progress) {
      progress.value = Math.min(limit, Math.max(0, elapsed));
      progress.setAttribute("aria-valuetext", en ? `${Math.min(limit, elapsed).toFixed(1)}s of ${limit}s` : `${Math.min(limit, elapsed).toFixed(1)}초 / ${limit}초`);
    }
  };

  const updateMeter = (index: number, level: LevelInfo): void => {
    qsa<HTMLElement>(el, `#story-level-${index} .level-bar`).forEach((bar, barIndex) => bar.classList.toggle("is-on", barIndex < level.bars));
    const label = el.querySelector<HTMLElement>(`#story-level-label-${index}`);
    if (label) label.textContent = en ? `Input level: ${level.label}` : `입력 레벨: ${level.label}`;
    const db = el.querySelector<HTMLElement>(`#story-level-db-${index}`);
    if (db) db.textContent = `${Math.round(level.db)} dB`;
    const state = levelAnnouncement[index];
    const now = performance.now();
    if (level.category !== state.category && (state.category === "" || now - state.at >= 1500)) {
      state.category = level.category;
      state.at = now;
      const liveEl = el.querySelector<HTMLElement>(`#story-level-live-${index}`);
      if (liveEl) liveEl.textContent = en ? `Input level: ${level.label}` : `입력 레벨: ${level.label}`;
    }
  };

  const handleRecordError = (index: number, error: unknown): void => {
    if (destroyed) return;
    const captureError =
      error instanceof CaptureError
        ? error
        : new CaptureError("unknown", t("마이크를 시작하지 못했어요. 파일을 불러와 보세요.", "Could not start the microphone. Try loading a file."));
    if (captureError.code === "cancelled") return;
    const message =
      captureError.code === "permission"
        ? t("마이크 권한이 거부됐어요. 주소창에서 허용으로 바꾸거나 파일 불러오기를 사용해 보세요.", "Microphone permission was denied. Allow it in the address bar or load a file instead.")
        : captureError.message;
    const session = activeSession;
    activeSession = null;
    activeSlot = null;
    activePhase = "idle";
    releaseUnloadGuard();
    if (session) session.cancel();
    setSlotError(index, message);
    renderSlot(index);
    updateEstimate();
    announce(t(`장면 ${index + 1} 녹음에 문제가 생겼어요. ${message}`, `There was a problem recording scene ${index + 1}. ${message}`));
  };

  const handleRecorded = async (index: number, result: CaptureResult): Promise<void> => {
    if (destroyed || decodeBusy[index]) return;
    decodeBusy[index] = true;
    try {
      const prepared = await prepareCaptureResult(getDecodeContext(), result, store.settings.maxRecordSec);
      if (destroyed) return;
      const slot = store.story.slots[index];
      slot.original = prepared.buffer;
      slot.source = "mic";
      slot.name = undefined;
      slot.warnings = prepared.warnings;
      decodeBusy[index] = false;
      activeSession = null;
      activeSlot = null;
      activePhase = "idle";
      releaseUnloadGuard();
      setSlotError(index, null);
      store.story.result = null;
      store.story.resultInfo = null;
      if (player.getState().kind === "story") player.stop();
      renderSlot(index);
      renderResultPanel();
      updateEstimate();
      announce(t(`장면 ${index + 1} 녹음이 준비됐어요.`, `Scene ${index + 1} recording is ready.`));
    } catch (error) {
      if (destroyed) return;
      decodeBusy[index] = false;
      activeSession = null;
      activeSlot = null;
      activePhase = "idle";
      releaseUnloadGuard();
      const message = error instanceof Error ? error.message : t("녹음을 읽지 못했어요. 다시 시도해 주세요.", "Could not read the recording. Please try again.");
      setSlotError(index, message);
      renderSlot(index);
      updateEstimate();
    }
  };

  const ensureRecordingPhase = (index: number, session: RecorderSession): void => {
    if (destroyed || activeSession !== session) return;
    if (activePhase === "requesting" && session.isRecording) {
      activePhase = "recording";
      if (!releaseUnload) releaseUnload = acquireUnloadGuard();
      renderSlot(index);
      announce(t(`장면 ${index + 1} 녹음을 시작했어요.`, `Scene ${index + 1} recording started.`));
    }
  };

  const startRecording = async (index: number): Promise<void> => {
    if (destroyed || merging || activeSlot !== null) return;
    setSlotError(index, null);
    const session = new RecorderSession();
    activeSession = session;
    activeSlot = index;
    activePhase = "requesting";
    lastSpokenSecond = -1;
    renderSlot(index);
    updateEstimate();
    announce(t(`장면 ${index + 1} 마이크 권한을 요청하고 있어요.`, `Asking for microphone permission for scene ${index + 1}.`));
    session
      .start(maxSec, {
        onTick: (elapsed, limit) => {
          if (destroyed || activeSession !== session) return;
          ensureRecordingPhase(index, session);
          if (activePhase !== "recording" && activePhase !== "stopping") return;
          updateTimer(index, elapsed, limit);
          const second = Math.floor(elapsed);
          if (activePhase === "recording" && elapsed < limit && second !== lastSpokenSecond) {
            lastSpokenSecond = second;
            announce(en ? `Recording scene ${index + 1}${second < 1 ? "" : `, ${second} seconds`}` : second < 1 ? `장면 ${index + 1} 녹음 중` : `장면 ${index + 1} 녹음 중 ${second}초`);
          }
          if (elapsed >= limit && activePhase === "recording") {
            releaseUnloadGuard();
            activePhase = "stopping";
            renderSlot(index);
            announce(t(`장면 ${index + 1} 최대 길이에 도달해 녹음을 멈췄어요.`, `Scene ${index + 1} reached the maximum length and stopped.`));
          }
        },
        onLevel: (level) => {
          if (destroyed || activeSession !== session) return;
          if (activePhase === "recording" || activePhase === "requesting") updateMeter(index, level);
        },
        onComplete: (result) => {
          if (activeSession !== session) return;
          void handleRecorded(index, result);
        },
        onError: (error) => {
          if (activeSession !== session) return;
          handleRecordError(index, error);
        },
      })
      .then(() => ensureRecordingPhase(index, session))
      .catch((error: unknown) => {
        if (activeSession !== session) return;
        handleRecordError(index, error);
      });
  };

  const stopActiveRecording = async (): Promise<void> => {
    const session = activeSession;
    const index = activeSlot;
    if (!session || index === null || activePhase !== "recording") return;
    releaseUnloadGuard();
    activePhase = "stopping";
    renderSlot(index);
    announce(t(`장면 ${index + 1} 녹음을 멈추고 다듬고 있어요.`, `Stopping and preparing scene ${index + 1}.`));
    try {
      const result = await session.stop();
      if (activeSession !== session) return;
      await handleRecorded(index, result);
    } catch (error) {
      if (activeSession !== session) return;
      handleRecordError(index, error);
    }
  };

  const cancelActiveRecording = (): void => {
    const session = activeSession;
    const index = activeSlot;
    activeSession = null;
    activeSlot = null;
    activePhase = "idle";
    releaseUnloadGuard();
    if (session) session.cancel();
    if (destroyed) return;
    if (index !== null) {
      renderSlot(index);
      updateEstimate();
      announce(t(`장면 ${index + 1} 녹음을 취소했어요.`, `Scene ${index + 1} recording cancelled.`));
    }
  };

  const handleFile = async (index: number, file: File): Promise<void> => {
    if (destroyed || merging) return;
    setSlotError(index, null);
    fileBusy[index] = true;
    renderSlot(index);
    updateEstimate();
    try {
      let prepared: Awaited<ReturnType<typeof prepareFileClip>>;
      const max = store.settings.maxRecordSec;
      try {
        prepared = await prepareFileClip(getDecodeContext(), file, max);
      } catch (error) {
        if (error instanceof FileNeedsRangeError || (error as { code?: string } | null)?.code === "needs-range") {
          const duration = error instanceof FileNeedsRangeError ? error.durationSec : (await probeAudioDuration(file)) ?? 300;
          const startSec = await pickLongFileRange(duration, max);
          if (startSec === null) {
            fileBusy[index] = false;
            renderSlot(index);
            updateEstimate();
            return;
          }
          prepared = await prepareLongFileClip(file, max, startSec, duration);
        } else throw error;
      }
      if (destroyed) return;
      const slot = store.story.slots[index];
      slot.original = prepared.buffer;
      slot.source = "file";
      slot.name = sanitizeFileName(file.name);
      slot.warnings = prepared.warnings;
      fileBusy[index] = false;
      setSlotError(index, null);
      store.story.result = null;
      store.story.resultInfo = null;
      if (player.getState().kind === "story") player.stop();
      renderSlot(index);
      renderResultPanel();
      updateEstimate();
      announce(t(`장면 ${index + 1} 파일을 불러왔어요.`, `Scene ${index + 1} file loaded.`));
    } catch (error) {
      if (destroyed) return;
      fileBusy[index] = false;
      const code = error && typeof error === "object" && "code" in error ? String((error as { code: unknown }).code) : "";
      let message = error instanceof Error ? error.message : t("파일을 불러오지 못했어요.", "Could not load the file.");
      if (en) {
        if (code === "decode") message = "This file format cannot be read in the browser. Try MP3 or WAV.";
        else if (code === "too-short") message = "The audio is too short. Please choose audio at least one second long.";
        else if (code === "too-large") message = "The file is too large. Choose an audio file under 20MB.";
        else if (code === "too-long") message = "Files longer than 15 minutes cannot be loaded at once.";
      }
      setSlotError(index, message);
      renderSlot(index);
      updateEstimate();
    }
  };

  const resetAll = async (): Promise<void> => {
    if (anyBusy()) return;
    if (readySlots().length === 0 && !store.story.result) {
      showToast(t("비울 장면이 아직 없어요.", "There are no scenes to clear yet."), "info", 2400);
      return;
    }
    const ok = await confirmAction({
      title: t("스토리 보드를 처음부터 다시 만들까요?", "Start the story board over?"),
      message: t("네 슬롯의 목소리와 합친 장면이 메모리에서 사라져요. 이미 내려받은 파일은 그대로 남아요.", "The four slot voices and the joined scene will disappear from memory. Downloaded files stay on your device."),
      confirmLabel: t("모두 비우기", "Clear all"),
      cancelLabel: t("취소", "Cancel"),
      tone: "danger",
    });
    if (!ok || destroyed) return;
    store.resetStory();
    if (titleInput) titleInput.value = "";
    if (ambienceSelect) ambienceSelect.value = "none";
    if (gapInput) gapInput.value = String(STORY_DEFAULT_GAP_MS);
    for (let i = 0; i < STORY_SLOT_COUNT; i += 1) {
      setSlotError(i, null);
      renderSlot(i);
    }
    renderResultPanel();
    updateEstimate();
    announce(t("스토리 보드를 모두 비웠어요.", "Story board cleared."));
  };

  const mergeScene = async (): Promise<void> => {
    if (destroyed || merging) return;
    const slots = readySlots();
    if (slots.length === 0) return;
    merging = true;
    const token = ++mergeToken;
    store.story.processing = true;
    player.stop();
    updateEstimate();
    setControlsDisabled(true);
    try {
      const rendered: AudioBuffer[] = [];
      const durations: number[] = [];
      const indices: number[] = [];
      for (let index = 0; index < store.story.slots.length; index += 1) {
        const slot = store.story.slots[index];
        if (!slot.original) continue;
        const params = effectParams(slot.effect);
        const buffer = params
          ? await applyParams(slot.original, params, 44100, { autoLevel: store.settings.autoLevel })
          : slot.original;
        if (token !== mergeToken || destroyed) return;
        rendered.push(buffer);
        durations.push(buffer.duration);
        indices.push(index);
      }
      const combined = concatBuffers(rendered, {
        gapSec: store.story.gapMs / 1000,
        maxSec: STORY_MAX_SEC,
        sampleRate: 44100,
      });
      if (token !== mergeToken || destroyed) return;
      const resultBuffer = combined.buffer as AudioBuffer;
      const ambience = store.story.ambience;
      if (ambience !== "none") {
        mixAmbienceIntoBuffer(resultBuffer, ambience, 0.11, 44100);
      }
      const plan = planStoryTimings(durations, store.story.gapMs);
      store.story.result = resultBuffer;
      store.story.resultInfo = {
        durationSec: combined.durationSec,
        rawDurationSec: combined.rawDurationSec,
        trimmed: combined.trimmed,
        timings: plan.timings.map((timing) => ({
          index: indices[timing.index] ?? timing.index,
          startSec: timing.startSec,
          endSec: timing.endSec,
          subtitle: store.story.slots[indices[timing.index] ?? timing.index]?.subtitle ?? "",
        })),
      };
      store.story.processing = false;
      merging = false;
      setControlsDisabled(false);
      renderResultPanel(true);
      updateEstimate();
      announce(
        combined.trimmed
          ? t(`장면이 완성됐어요. ${STORY_MAX_SEC}초를 넘어 뒤쪽을 잘랐어요.`, `Scene ready. It exceeded ${STORY_MAX_SEC} seconds, so the end was trimmed.`)
          : t(`장면이 완성됐어요. 길이는 ${formatDuration(combined.durationSec)}이에요.`, `Scene ready. Length is ${formatDuration(combined.durationSec)}.`),
      );
      const reduced = prefersReducedMotion(store.settings);
      resultTitle.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      resultTitle.focus({ preventScroll: true });
    } catch (error) {
      if (token !== mergeToken || destroyed) return;
      store.story.processing = false;
      merging = false;
      setControlsDisabled(false);
      updateEstimate();
      const message = error instanceof Error && error.message ? error.message : t(EFFECT_ERROR_MESSAGE, "Something went wrong while applying the effect. Please try again.");
      showToast(message, "error", 6000);
    }
  };

  titleInput.addEventListener("input", () => {
    store.story.title = titleInput.value.slice(0, 50);
    if (store.story.result) renderResultPanel(false);
  });
  ambienceSelect.addEventListener("change", () => {
    store.story.ambience = ambienceSelect.value as StoryAmbience;
    invalidateResult();
  });
  gapInput.addEventListener("input", () => {
    const value = Math.min(STORY_MAX_GAP_MS, Math.max(STORY_MIN_GAP_MS, Math.round(Number(gapInput.value) / 100) * 100));
    store.story.gapMs = Number.isFinite(value) ? value : STORY_DEFAULT_GAP_MS;
    gapOut.textContent = `${(store.story.gapMs / 1000).toFixed(1)}s`;
    invalidateResult();
  });
  mergeBtn.addEventListener("click", () => {
    void mergeScene();
  });
  qs<HTMLButtonElement>(el, "#story-reset-all").addEventListener("click", () => {
    void resetAll();
  });

  fileInputs.forEach((input, index) => {
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      input.value = "";
      if (file) void handleFile(index, file);
    });
  });

  playBtn.addEventListener("click", () => {
    const result = store.story.result;
    if (!result) return;
    const state = player.getState();
    if (state.playing && state.kind === "story") player.stop();
    else player.playStory(result);
  });
  downloadWavBtn.addEventListener("click", () => {
    const result = store.story.result;
    if (!result) return;
    const filename = buildWavFilename("story");
    downloadWav(result, filename);
    showToast(en ? `Story scene WAV created: ${filename}` : `스토리 장면 WAV를 만들었어요: ${filename}`, "success", 5000);
  });
  downloadSrtBtn.addEventListener("click", () => {
    const timings = flatTimings();
    const srt = buildStorySrt(timings, store.story.title);
    if (!srt) {
      showToast(t("자막이 있는 슬롯이 없어요. 자막을 적고 다시 합쳐 주세요.", "No slot has a subtitle yet. Add subtitles and join again."), "info", 3600);
      return;
    }
    const filename = `voice-lab_story_${formatFileStamp()}.srt`;
    downloadBlob(new Blob([srt], { type: "text/plain;charset=utf-8" }), filename);
    showToast(en ? `Subtitles created: ${filename}` : `자막 파일을 만들었어요: ${filename}`, "success", 4600);
  });

  const unsubscribePlayer = player.subscribe((state: PlaybackState) => {
    if (destroyed) return;
    const playing = state.playing && state.kind === "story";
    playBtn.classList.toggle("is-active", playing);
    playBtn.setAttribute("aria-pressed", playing ? "true" : "false");
    playStatus.classList.toggle("is-playing", playing);
    const statusText = playing ? t("재생 중: 스토리 장면", "Playing: story scene") : t("아직 재생하지 않았어요", "Not playing yet");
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
    if (store.story.result) renderResultPanel(false);
  };
  window.addEventListener(SETTINGS_CHANGED_EVENT, onSettings);

  const onPageHide = (): void => {
    if (activeSession) {
      const session = activeSession;
      activeSession = null;
      activeSlot = null;
      activePhase = "idle";
      releaseUnloadGuard();
      session.cancel();
    }
  };
  window.addEventListener("pagehide", onPageHide);

  for (let i = 0; i < STORY_SLOT_COUNT; i += 1) renderSlot(i);
  renderResultPanel(false);
  updateEstimate();

  return {
    el,
    destroy() {
      destroyed = true;
      mergeToken += 1;
      merging = false;
      store.story.processing = false;
      if (activeSession) {
        const session = activeSession;
        activeSession = null;
        activeSlot = null;
        activePhase = "idle";
        releaseUnloadGuard();
        session.cancel();
      }
      releaseUnloadGuard();
      unsubscribePlayer();
      window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettings);
      window.removeEventListener("pagehide", onPageHide);
      if (player.getState().kind === "story") player.stop();
      storyWave?.destroy();
      storyWave = null;
    },
  };
}
