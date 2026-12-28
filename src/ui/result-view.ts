import { startNewRecordingFlow, requestMainFileImport } from "../app/actions";
import { SETTINGS_CHANGED_EVENT } from "../app/events";
import { navigate } from "../app/router";
import { prefersReducedMotion, store } from "../app/store";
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
import { cloneParams, describeCustomParams, describeParamChips } from "../domain/params";
import { CORE_PRESETS, EXTRA_PRESETS, getPreset } from "../domain/presets";
import type { EffectParams, Preset, PresetId } from "../domain/types";
import { escapeHtml, qs, qsa } from "./dom";
import { icon } from "./icons";
import { presetPickHtml } from "./preset-ui";
import { showToast } from "./toast";
import type { View } from "./view";
import { WaveformCanvas, type WaveLane } from "./waveform-view";
import { renderWaveformCardPng, type WaveformCardPalette } from "./waveform-export";

type KindInfo = {
  code: string;
  label: string;
  preset: Preset | null;
  custom: boolean;
  hasResult: boolean;
};

function currentKind(): KindInfo {
  const clip = store.clip;
  if (clip.result && clip.resultParams) {
    if (clip.presetId) {
      const preset = getPreset(clip.presetId);
      return { code: preset.id, label: preset.label, preset, custom: false, hasResult: true };
    }
    return { code: "custom", label: "실험실 설정", preset: null, custom: true, hasResult: true };
  }
  return { code: "custom", label: "변신", preset: null, custom: false, hasResult: false };
}

function activeExplanation(info: KindInfo): { lines: [string, string, string]; chips: string[] } | null {
  const params = store.clip.resultParams;
  if (!params) return null;
  if (info.preset) return { lines: info.preset.explanation, chips: describeParamChips(params) };
  return { lines: describeCustomParams(params), chips: describeParamChips(params) };
}

function buildWaveSummary(originalDuration: number, resultDuration: number, params: EffectParams): string {
  const diff = resultDuration - originalDuration;
  const parts: string[] = [];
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
  if (store.clip.originalSource === "file") return "파일에서 불러옴";
  return "마이크로 녹음";
}

function playbackDescription(state: PlaybackState): string {
  if (!state.playing) return "아직 재생하지 않았어요";
  if (state.kind === "original") return "재생 중: 원본";
  if (state.kind === "result") return "재생 중: 변신";
  if (state.kind === "sequence") {
    if (state.phase === "original") return "연속 듣기 · 원본 재생 중";
    if (state.phase === "gap") return "연속 듣기 · 잠시 후 변신이 재생돼요";
    return "연속 듣기 · 변신 재생 중";
  }
  return "재생 중";
}

function emptyResultView(): View {
  const el = document.createElement("div");
  el.className = "view result-view";
  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} 홈으로</a>
      <span class="step-tag">STEP 02 · RESULT</span>
    </div>
    <section class="empty-console" aria-labelledby="empty-title">
      <span class="empty-console__icon">${icon("mic", 36)}</span>
      <p class="eyebrow">NO VOICE YET</p>
      <h1 id="empty-title">아직 준비된 목소리가 없어요</h1>
      <p>녹음하거나 오디오 파일을 불러오면 여기에서 프리셋을 골라 변신할 수 있어요. 클립은 새로고침하면 사라져요.</p>
      <div class="empty-console__actions">
        <button type="button" class="btn btn--primary btn--hero btn-pulse" id="empty-start">${icon("mic", 20)} 녹음 시작</button>
        <button type="button" class="btn btn--secondary" id="empty-upload">${icon("upload", 18)} 오디오 파일 불러오기</button>
        <a class="btn btn--ghost" href="#/home">홈으로</a>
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

  el.innerHTML = `
    <div class="page-top">
      <button type="button" class="crumb crumb--button" id="result-new-record">${icon("arrow-left", 16)} 새로 녹음</button>
      <span class="step-tag">STEP 02 · RESULT</span>
    </div>

    <header class="result-head">
      <div class="result-head__copy">
        <p class="eyebrow">VOICE TRANSFORM RESULT</p>
        <h1 id="result-title" class="result-title">어떤 목소리로 바꿔 볼까요?</h1>
        <p class="result-meta">
          <span class="meta-chip">${icon(store.clip.originalSource === "file" ? "folder" : "mic", 14)} ${sourceLabel()}</span>
          <span class="meta-chip" id="meta-original-duration">원본 ${formatSeconds(store.clip.durationSec)}</span>
          <span class="meta-chip meta-chip--muted" data-clip-name-wrap></span>
        </p>
      </div>
      <div class="result-head__actions">
        <a class="btn btn--ghost btn--small" href="#/lab">${icon("flask", 16)} 실험실</a>
        <a class="btn btn--ghost btn--small" href="#/help">${icon("help", 16)} 소리 원리</a>
      </div>
    </header>

    <div class="notice-stack" id="result-warnings"></div>
    <p class="visually-hidden" id="result-announce" role="status" aria-live="polite" aria-atomic="true"></p>

    <div class="result-layout" id="result-layout" data-has-result="false">
      <div class="result-main">
        <section class="panel wave-panel" aria-labelledby="wave-title">
          <header class="panel-head">
            <div>
              <p class="eyebrow">WAVEFORM A/B</p>
              <h2 id="wave-title" class="panel-title">파형 비교</h2>
            </div>
            <div class="wave-legend" aria-hidden="true">
              <span class="wave-legend__item wave-legend__item--original"><i></i><span id="legend-original">원본 0:00.0</span></span>
              <span class="wave-legend__item wave-legend__item--result"><i></i><span id="legend-result">변신 대기 중</span></span>
            </div>
          </header>
          <div class="wave-canvas-wrap">
            <canvas id="wave-canvas" class="wave-canvas" data-accent="custom"></canvas>
          </div>
          <p class="wave-summary" id="wave-summary"></p>
        </section>

        <section class="panel ab-panel" aria-labelledby="ab-title">
          <header class="panel-head panel-head--wrap">
            <div>
              <p class="eyebrow">LISTEN &amp; COMPARE</p>
              <h2 id="ab-title" class="panel-title">원본과 변신 듣기</h2>
            </div>
            <p class="play-status" id="play-status" role="status" aria-live="polite" aria-atomic="true">
              <span class="led" aria-hidden="true"></span><span id="play-status-text">아직 재생하지 않았어요</span>
            </p>
          </header>
          <div class="transport">
            <button type="button" class="btn transport-btn" id="play-original" aria-pressed="false">
              ${icon("play", 18)}<span>원본 듣기</span>
            </button>
            <button type="button" class="btn btn--primary transport-btn" id="play-result" aria-pressed="false" disabled>
              ${icon("play", 18)}<span>결과 듣기</span>
            </button>
            <button type="button" class="btn transport-btn transport-btn--wide" id="play-sequence" aria-pressed="false" disabled>
              ${icon("play", 18)}<span>연속으로 듣기<small>원본 → 1.5초 → 변신</small></span>
            </button>
          </div>
          <div class="transport-progress">
            <progress id="play-progress" max="1" value="0" aria-label="재생 진행률"></progress>
            <span id="play-time" class="transport-time" aria-hidden="true">0:00 / 0:00</span>
          </div>
          <p class="ab-hint">자동으로 재생하지 않아요. 버튼을 누르면 바로 들려요. 재생 중 다른 버튼을 누르면 지금 소리는 즉시 멈춰요.</p>
        </section>

        <section class="panel principle-panel" id="principle-panel" aria-labelledby="principle-title"></section>
      </div>

      <aside class="result-side">
        <section class="panel picker-panel" id="picker-panel" aria-labelledby="picker-title">
          <header class="panel-head panel-head--stack">
            <div>
              <p class="eyebrow">PRESETS</p>
              <h2 id="picker-title" class="panel-title">어떤 목소리로 바꿀까요?</h2>
            </div>
            <p class="picker-note">카드를 누르면 이 기기에서 바로 변신해요. 결과는 자동 재생되지 않아요.</p>
          </header>
          <div class="preset-picker" id="preset-picker" aria-busy="false">
            <p class="picker-group-label">기본 변신</p>
            <div class="preset-picker__grid">
              ${CORE_PRESETS.map((preset) => presetPickHtml(preset, false)).join("")}
            </div>
            <p class="picker-group-label">더 많은 변신</p>
            <div class="preset-picker__grid">
              ${EXTRA_PRESETS.map((preset) => presetPickHtml(preset, false)).join("")}
            </div>
          </div>
          <p class="processing-line picker-processing" id="picker-processing" hidden>
            <span class="spinner" aria-hidden="true"></span> 목소리를 변신하고 있어요…
          </p>
        </section>

        <section class="panel side-note" aria-labelledby="side-title">
          <h2 id="side-title" class="panel-title panel-title--small">${icon("shield", 18)} 이 기기 안에서만</h2>
          <p>변신 결과는 메모리에만 있어요. <strong>WAV 내려받기</strong>를 누를 때만 파일이 만들어지고, 서버로는 아무것도 보내지 않아요.</p>
        </section>
      </aside>
    </div>

    <section class="result-actions" aria-label="저장과 다음 작업">
      <div class="result-actions__primary">
        <button type="button" class="btn btn--primary btn--hero" id="download-wav" disabled>
          ${icon("download", 21)}<span>WAV 내려받기</span>
        </button>
        <button type="button" class="btn btn--secondary" id="download-png" disabled>
          ${icon("image", 19)}<span>파형 카드 PNG 저장</span>
        </button>
      </div>
      <div class="result-actions__secondary">
        <button type="button" class="btn btn--ghost" id="try-another" disabled>${icon("reset", 17)} 다른 효과 적용</button>
        <button type="button" class="btn btn--ghost" id="tune-in-lab" disabled>${icon("flask", 17)} 실험실에서 더 조절하기</button>
        <button type="button" class="btn btn--ghost" id="open-duo">${icon("chat", 17)} 대화 장면 만들기</button>
      </div>
      <p class="field-hint result-actions__hint">${icon("lock", 14)} 결과는 새로고침하면 사라져요. 내려받은 WAV·PNG 파일만 기기에 남아요.</p>
    </section>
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
  const canvas = qs<HTMLCanvasElement>(el, "#wave-canvas");
  const waveSummary = qs<HTMLElement>(el, "#wave-summary");
  const legendOriginal = qs<HTMLElement>(el, "#legend-original");
  const legendResult = qs<HTMLElement>(el, "#legend-result");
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
  const downloadWavBtn = qs<HTMLButtonElement>(el, "#download-wav");
  const downloadPngBtn = qs<HTMLButtonElement>(el, "#download-png");
  const tryAnotherBtn = qs<HTMLButtonElement>(el, "#try-another");
  const tuneInLabBtn = qs<HTMLButtonElement>(el, "#tune-in-lab");
  const openDuoBtn = qs<HTMLButtonElement>(el, "#open-duo");
  const announceEl = qs<HTMLElement>(el, "#result-announce");
  const pickerButtons = qsa<HTMLButtonElement>(el, ".preset-pick[data-preset]");
  const wavePanel = qs<HTMLElement>(el, ".wave-panel");

  const wave = new WaveformCanvas(canvas, {
    reducedMotion: () => prefersReducedMotion(store.settings),
    emptyLaneText: "프리셋을 고르면 여기에 나타나요",
  });

  const setPickerPressed = (): void => {
    for (const button of pickerButtons) {
      const selected = Boolean(store.clip.result) && store.clip.presetId === button.dataset.preset;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    }
  };

  const renderPrinciple = (info: KindInfo): void => {
    const explanation = activeExplanation(info);
    if (!explanation || !store.clip.result || !store.clip.resultParams) {
      principlePanel.innerHTML = `
        <header class="panel-head panel-head--stack">
          <div>
            <p class="eyebrow">HOW IT CHANGES</p>
            <h2 id="principle-title" class="panel-title">무엇을 바꿨나요?</h2>
          </div>
        </header>
        <p class="principle-empty">아직 변신하지 않았어요. 프리셋 카드를 고르면 소리에 어떤 변화를 주는지 세 줄로 알려 드려요. 소리 없이도 파형과 숫자만으로 비교할 수 있어요.</p>
      `;
      return;
    }
    const originalDur = store.clip.durationSec;
    const resultDur = store.clip.result.duration;
    const ratio = originalDur > 0 ? resultDur / originalDur : 1;
    const diff = resultDur - originalDur;
    const diffText =
      Math.abs(diff) < 0.05
        ? "길이는 원본과 거의 같아요."
        : diff < 0
          ? `길이가 ${Math.abs(diff).toFixed(1)}초 짧아졌어요. (${ratio.toFixed(2)}배)`
          : `길이가 ${diff.toFixed(1)}초 길어졌어요. 울림 꼬리가 포함된 길이예요. (${ratio.toFixed(2)}배)`;
    principlePanel.dataset.accent = info.code === "custom" ? "custom" : info.code;
    principlePanel.innerHTML = `
      <header class="panel-head panel-head--stack">
        <div>
          <p class="eyebrow">HOW IT CHANGES</p>
          <h2 id="principle-title" class="panel-title">${escapeHtml(info.label)}, 무엇을 바꿨나요?</h2>
        </div>
      </header>
      <div class="principle-body">
        <ul class="principle-lines">
          ${explanation.lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
        </ul>
        <div class="duration-compare">
          <div class="duration-compare__pair">
            <span class="duration-compare__label">원본</span>
            <strong>${formatDuration(originalDur)}</strong>
            <span class="duration-compare__arrow" aria-hidden="true">${icon("arrow-right", 16)}</span>
            <span class="duration-compare__label">변신</span>
            <strong>${formatDuration(resultDur)}</strong>
          </div>
          <p>${diffText}</p>
        </div>
        <div class="param-summary">
          <p class="param-summary__label">적용된 효과 수치</p>
          <ul class="chip-list">
            ${explanation.chips.map((chip) => `<li>${escapeHtml(chip)}</li>`).join("")}
          </ul>
        </div>
      </div>
    `;
  };

  const renderResultArea = (animate: boolean): void => {
    const clip = store.clip;
    const original = clip.original;
    if (!original) return;
    const info = currentKind();
    const hasResult = info.hasResult && clip.result !== null && clip.resultParams !== null;

    layoutEl.dataset.hasResult = hasResult ? "true" : "false";
    titleEl.textContent = hasResult ? `${info.label} 목소리로 변신했어요` : "어떤 목소리로 바꿔 볼까요?";

    legendOriginal.textContent = `원본 ${formatDuration(original.duration)}`;
    legendResult.textContent = hasResult ? `변신 ${formatDuration(clip.result!.duration)}` : "변신 대기 중";

    let summary = "아직 변신 결과가 없어요. 프리셋을 고르면 원본과 변신 파형을 나란히 비교해요.";
    let ariaLabel = `원본 ${formatSeconds(original.duration)} 파형. 아직 변신 결과가 없어요. 프리셋을 고르면 원본과 변신 파형을 나란히 비교할 수 있어요.`;
    if (hasResult && clip.result && clip.resultParams) {
      summary = buildWaveSummary(original.duration, clip.result.duration, clip.resultParams);
      ariaLabel = `원본 ${formatSeconds(original.duration)} 파형과 변신 ${formatSeconds(clip.result.duration)} 파형 비교. ${summary}`;
    }
    waveSummary.textContent = summary;
    canvas.setAttribute("aria-label", ariaLabel);
    const accentCode = hasResult ? info.code : "custom";
    canvas.dataset.accent = accentCode;
    wavePanel.dataset.accent = accentCode;
    const lanes: WaveLane[] = [
      { buffer: original, label: "원본" },
      { buffer: hasResult ? clip.result : null, label: "변신", emptyText: "프리셋을 고르면 여기에 나타나요" },
    ];
    wave.setLanes(lanes, animate && hasResult);

    renderPrinciple(info);
    setPickerPressed();

    playResultBtn.disabled = !hasResult;
    playSequenceBtn.disabled = !hasResult;
    downloadWavBtn.disabled = !hasResult || busy;
    downloadPngBtn.disabled = !hasResult || busy;
    tryAnotherBtn.disabled = !hasResult || busy;
    tuneInLabBtn.disabled = !hasResult || busy;
    picker.setAttribute("aria-busy", busy ? "true" : "false");
    picker.classList.toggle("is-busy", busy);
    pickerProcessing.hidden = !busy;
    for (const button of pickerButtons) {
      if (busy) button.setAttribute("aria-disabled", "true");
      else button.removeAttribute("aria-disabled");
    }

    if (!hasResult) player.stop();
  };

  const updatePlayback = (state: PlaybackState): void => {
    if (destroyed) return;
    const hasResult = Boolean(store.clip.result);
    const activeKind = state.playing ? state.kind : null;
    playOriginalBtn.classList.toggle("is-active", activeKind === "original");
    playResultBtn.classList.toggle("is-active", activeKind === "result");
    playSequenceBtn.classList.toggle("is-active", activeKind === "sequence");
    playOriginalBtn.setAttribute("aria-pressed", activeKind === "original" ? "true" : "false");
    playResultBtn.setAttribute("aria-pressed", activeKind === "result" ? "true" : "false");
    playSequenceBtn.setAttribute("aria-pressed", activeKind === "sequence" ? "true" : "false");
    playStatus.classList.toggle("is-playing", state.playing);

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

  const applyPreset = async (presetId: PresetId): Promise<void> => {
    if (busy || destroyed) return;
    const original = store.clip.original;
    if (!original) return;
    const preset = getPreset(presetId);
    const params: EffectParams = cloneParams(preset.params);
    const token = ++operationToken;
    busy = true;
    store.clip.processing = true;
    player.stop();
    renderResultArea(false);
    try {
      const rendered = await applyParams(original, params);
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
      renderResultArea(true);
      announceEl.textContent = `‘${preset.label}’ 변신 결과가 준비됐어요. 결과 듣기를 눌러 들어 보세요.`;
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

  for (const button of pickerButtons) {
    button.addEventListener("click", () => {
      const id = button.dataset.preset as PresetId | undefined;
      if (id) void applyPreset(id);
    });
  }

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
    const filename = buildWavFilename(info.code);
    downloadWav(result, filename);
    showToast(`WAV 파일을 만들었어요: ${filename}`, "success", 5200);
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
        showToast("파형 카드 이미지를 만들지 못했어요. 다시 시도해 주세요.", "error", 5500);
        return;
      }
      const filename = buildPngFilename(info.code);
      downloadBlob(blob, filename);
      showToast(`파형 카드 PNG를 만들었어요: ${filename}`, "success", 5200);
    })();
  });

  tryAnotherBtn.addEventListener("click", () => {
    if (busy) return;
    operationToken += 1;
    busy = false;
    store.resetResult();
    renderResultArea(false);
    announceEl.textContent = "결과만 비웠어요. 다른 프리셋을 골라 보세요.";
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
  };
  window.addEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);

  const unsubscribePlayer = player.subscribe(updatePlayback);
  renderResultArea(false);

  return {
    el,
    destroy() {
      destroyed = true;
      operationToken += 1;
      busy = false;
      store.clip.processing = false;
      unsubscribePlayer();
      window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);
      player.stop();
      wave.destroy();
      // Keep the rendered result in memory: navigating to the lab or help
      // should not throw away a clip the user may return to.
    },
  };
}
