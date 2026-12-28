import { requestMainFileImport, startNewRecordingFlow } from "../app/actions";
import { navigate } from "../app/router";
import { store } from "../app/store";
import { EFFECT_ERROR_MESSAGE, applyParams } from "../audio/effects";
import {
  DEFAULT_EFFECT_PARAMS,
  buildShareUrl,
  clampParams,
  cloneParams,
  describeCustomParams,
  describeParamChips,
  filtersToTone,
  toneToFilters,
} from "../domain/params";
import { CORE_PRESETS, EXTRA_PRESETS, getPreset, isPresetId } from "../domain/presets";
import type { EffectParams } from "../domain/types";
import { copyText, escapeHtml, qs } from "./dom";
import { icon } from "./icons";
import { signalTrace } from "./preset-ui";
import { showToast } from "./toast";
import type { View } from "./view";

/** Fit a draft into the sliders' ranges (echo time slider starts at 50ms). */
function normalizeForLab(input: EffectParams): EffectParams {
  const params = clampParams(input);
  const echoRounded = Math.round(params.echoMs / 5) * 5;
  params.echoMs = Math.min(600, Math.max(50, echoRounded));
  return params;
}

function percent(value: number): number {
  return Math.round(Math.max(0, Math.min(1, value)) * 100);
}

function extendedChips(params: EffectParams): string[] {
  return describeParamChips(params).filter(
    (chip) => chip.includes("밴드패스") || chip.includes("리버브") || chip.includes("합창") || chip.includes("왜곡"),
  );
}

export function renderLabView(): View {
  const el = document.createElement("div");
  el.className = "view lab-view";
  const hasClip = Boolean(store.clip.original);
  let draft = normalizeForLab(store.labDraft);
  let tone = filtersToTone(draft);
  let destroyed = false;
  let busy = false;
  let operationToken = 0;

  const presetOptions = (presets: typeof CORE_PRESETS): string =>
    presets.map((preset) => `<option value="${preset.id}">${escapeHtml(preset.label)} — ${escapeHtml(preset.description)}</option>`).join("");

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="${hasClip ? "#/result" : "#/home"}">${icon("arrow-left", 16)} ${hasClip ? "변신 결과" : "홈"}으로</a>
      <span class="step-tag">STEP 03 · CUSTOM LAB</span>
    </div>

    <header class="page-head">
      <p class="eyebrow">CUSTOM VOICE LAB</p>
      <h1>목소리의 재료를 직접 조절해요</h1>
      <p>속도와 높이, 로봇 변조, 에코, 톤, 음량을 슬라이더로 바꿔 보세요. 만든 설정은 링크로 공유할 수 있고, 링크에는 소리가 아니라 숫자만 담겨요.</p>
    </header>

    <div id="lab-banner" class="lab-banner-slot"></div>

    <div class="lab-layout">
      <section class="panel lab-console" aria-labelledby="lab-console-title">
        <header class="panel-head panel-head--wrap">
          <div>
            <p class="eyebrow">CONTROL DESK</p>
            <h2 id="lab-console-title" class="panel-title">실험실 콘솔</h2>
          </div>
          <div class="lab-preset-load">
            <label for="lab-preset-select">프리셋 값 불러오기</label>
            <select id="lab-preset-select" class="select-input">
              <option value="">프리셋 고르기…</option>
              <optgroup label="기본 변신">${presetOptions(CORE_PRESETS)}</optgroup>
              <optgroup label="더 많은 변신">${presetOptions(EXTRA_PRESETS)}</optgroup>
            </select>
          </div>
        </header>

        ${
          hasClip
            ? ""
            : `<div class="lab-noclip" role="note">
                <span class="lab-noclip__icon">${icon("mic", 22)}</span>
                <div>
                  <strong>아직 목소리가 없어요</strong>
                  <p>슬라이더를 먼저 맞춰 둘게요. 목소리를 준비한 뒤 실험실로 돌아와 <b>적용해서 듣기</b>를 누르면 돼요.</p>
                  <div class="record-action-row">
                    <button type="button" class="btn btn--primary btn--small" id="lab-record">${icon("mic", 17)} 녹음 시작</button>
                    <button type="button" class="btn btn--secondary btn--small" id="lab-upload">${icon("upload", 17)} 오디오 파일 불러오기</button>
                  </div>
                </div>
              </div>`
        }

        <div class="lab-sliders">
          <div class="lab-slider">
            <div class="lab-slider__head">
              <label for="lab-rate">속도 / 높이</label>
              <output for="lab-rate" id="out-rate" class="lab-slider__value">1.00×</output>
            </div>
            <input type="range" id="lab-rate" class="range-input" min="0.6" max="1.8" step="0.01" value="${draft.rate}" />
            <div class="lab-slider__scale" aria-hidden="true"><span>0.60× 느리고 낮게</span><span>1.80× 빠르고 높게</span></div>
            <p class="field-hint">재생 속도를 바꾸면 높이와 길이가 함께 변해요.</p>
          </div>

          <div class="lab-slider">
            <div class="lab-slider__head">
              <label for="lab-robot">로봇 변조</label>
              <output for="lab-robot" id="out-robot" class="lab-slider__value">0%</output>
            </div>
            <input type="range" id="lab-robot" class="range-input" min="0" max="100" step="1" value="${percent(draft.robotMix)}" />
            <div class="lab-slider__scale" aria-hidden="true"><span>0% 끔</span><span>100% 강하게</span></div>
            <p class="field-hint">진폭을 ${draft.robotHz}Hz로 규칙적으로 떨리게 해요. 올릴수록 떨림이 깊어져요.</p>
          </div>

          <div class="lab-slider lab-slider--pair">
            <div class="lab-slider__head">
              <label for="lab-echo-mix">에코</label>
              <output for="lab-echo-mix" id="out-echo-mix" class="lab-slider__value">0%</output>
            </div>
            <div class="lab-pair">
              <div class="lab-pair__item">
                <input type="range" id="lab-echo-mix" class="range-input" min="0" max="100" step="1" value="${percent(draft.echoMix)}" aria-label="에코 양" />
                <div class="lab-slider__scale" aria-hidden="true"><span>0% 끔</span><span>100%</span></div>
              </div>
              <div class="lab-pair__item">
                <div class="lab-slider__subhead"><label for="lab-echo-time">에코 시간</label><output for="lab-echo-time" id="out-echo-time" class="lab-slider__value lab-slider__value--small">${draft.echoMs}ms</output></div>
                <input type="range" id="lab-echo-time" class="range-input" min="50" max="600" step="5" value="${draft.echoMs}" />
                <div class="lab-slider__scale" aria-hidden="true"><span>50ms 짧게</span><span>600ms 길게</span></div>
              </div>
            </div>
            <p class="field-hint">에코 양은 메아리의 크기, 에코 시간은 메아리가 돌아오는 간격이에요.</p>
          </div>

          <div class="lab-slider">
            <div class="lab-slider__head">
              <label for="lab-tone">톤</label>
              <output for="lab-tone" id="out-tone" class="lab-slider__value">원래대로</output>
            </div>
            <input type="range" id="lab-tone" class="range-input range-input--tone" min="-1" max="1" step="0.01" value="${tone}" />
            <div class="lab-slider__scale" aria-hidden="true"><span>저음 · 높은 소리 줄이기</span><span>고음 · 낮은 소리 줄이기</span></div>
            <p class="field-hint">가운데(0)는 필터를 끄고, 왼쪽은 로우패스·오른쪽은 하이패스 필터를 써요.</p>
          </div>

          <div class="lab-slider">
            <div class="lab-slider__head">
              <label for="lab-volume">음량</label>
              <output for="lab-volume" id="out-volume" class="lab-slider__value">100%</output>
            </div>
            <input type="range" id="lab-volume" class="range-input" min="0" max="100" step="5" value="${percent(draft.volume)}" />
            <div class="lab-slider__scale" aria-hidden="true"><span>0% 무음</span><span>100% 원래 크기</span></div>
            <p class="field-hint">출력 크기만 조절해요. 너무 낮추면 결과가 거의 들리지 않을 수 있어요.</p>
          </div>
        </div>

        <div class="lab-extras" id="lab-extras" hidden></div>

        <div class="lab-actions">
          <button type="button" class="btn btn--ghost" id="lab-reset">${icon("reset", 17)} 값 초기화</button>
          ${
            hasClip
              ? `<button type="button" class="btn btn--primary btn--hero" id="lab-apply">${icon("play", 20)}<span>적용해서 듣기</span></button>`
              : ""
          }
          <p class="lab-save-note">${icon("lock", 14)} 마지막 실험실 설정만 이 브라우저에 기억해요. 오디오는 저장하지 않아요.</p>
        </div>
        <p class="processing-line" id="lab-processing" hidden><span class="spinner" aria-hidden="true"></span> 목소리에 설정을 적용하고 있어요…</p>
      </section>

      <aside class="lab-side">
        <section class="panel lab-summary" aria-labelledby="lab-summary-title">
          <header class="panel-head panel-head--stack">
            <div>
              <p class="eyebrow">LIVE SUMMARY</p>
              <h2 id="lab-summary-title" class="panel-title">지금 설정</h2>
            </div>
          </header>
          <div class="lab-summary__trace" id="lab-trace" aria-hidden="true"></div>
          <div class="lab-summary__chips" id="lab-chips"></div>
          <div class="lab-summary__lines" id="lab-lines"></div>
        </section>

        <section class="panel share-panel" aria-labelledby="share-title">
          <header class="panel-head panel-head--stack">
            <div>
              <p class="eyebrow">SHARE THE RECIPE</p>
              <h2 id="share-title" class="panel-title panel-title--small">${icon("link", 18)} 설정 링크 공유</h2>
            </div>
          </header>
          <p class="share-note">효과 숫자만 링크에 담겨요. 내 목소리나 녹음 파일은 절대 들어가지 않아요.</p>
          <label class="visually-hidden" for="lab-share-url">공유 링크</label>
          <input type="text" id="lab-share-url" class="share-url" readonly spellcheck="false" />
          <div class="share-actions">
            <button type="button" class="btn btn--secondary btn--small" id="lab-copy">${icon("copy", 16)} 링크 복사</button>
            <span class="field-hint">링크를 연 사람은 자기 목소리로 같은 설정을 적용해 볼 수 있어요.</span>
          </div>
        </section>
      </aside>
    </div>

    <p class="visually-hidden" id="lab-live" role="status" aria-live="polite" aria-atomic="true"></p>
  `;

  const sliders = {
    rate: qs<HTMLInputElement>(el, "#lab-rate"),
    robot: qs<HTMLInputElement>(el, "#lab-robot"),
    echoMix: qs<HTMLInputElement>(el, "#lab-echo-mix"),
    echoTime: qs<HTMLInputElement>(el, "#lab-echo-time"),
    tone: qs<HTMLInputElement>(el, "#lab-tone"),
    volume: qs<HTMLInputElement>(el, "#lab-volume"),
  };
  const outputs = {
    rate: qs<HTMLOutputElement>(el, "#out-rate"),
    robot: qs<HTMLOutputElement>(el, "#out-robot"),
    echoMix: qs<HTMLOutputElement>(el, "#out-echo-mix"),
    echoTime: qs<HTMLOutputElement>(el, "#out-echo-time"),
    tone: qs<HTMLOutputElement>(el, "#out-tone"),
    volume: qs<HTMLOutputElement>(el, "#out-volume"),
  };
  const presetSelect = qs<HTMLSelectElement>(el, "#lab-preset-select");
  const extrasBox = qs<HTMLElement>(el, "#lab-extras");
  const applyBtn = el.querySelector<HTMLButtonElement>("#lab-apply");
  const processingEl = qs<HTMLElement>(el, "#lab-processing");
  const resetBtn = qs<HTMLButtonElement>(el, "#lab-reset");
  const copyBtn = qs<HTMLButtonElement>(el, "#lab-copy");
  const shareUrlInput = qs<HTMLInputElement>(el, "#lab-share-url");
  const bannerBox = qs<HTMLElement>(el, "#lab-banner");
  const live = qs<HTMLElement>(el, "#lab-live");
  const traceBox = qs<HTMLElement>(el, "#lab-trace");
  const chipsBox = qs<HTMLElement>(el, "#lab-chips");
  const linesBox = qs<HTMLElement>(el, "#lab-lines");

  const announce = (message: string): void => {
    live.textContent = "";
    window.setTimeout(() => {
      if (!destroyed) live.textContent = message;
    }, 30);
  };

  const toneText = (): string => {
    if (draft.highpassHz > 0 && draft.lowpassHz > 0) {
      return `하이패스 ${draft.highpassHz} + 로우패스 ${draft.lowpassHz}Hz`;
    }
    if (draft.highpassHz > 0) return `+${tone.toFixed(2)} · 하이패스 ${draft.highpassHz}Hz`;
    if (draft.lowpassHz > 0) return `${tone.toFixed(2)} · 로우패스 ${draft.lowpassHz}Hz`;
    return "원래대로";
  };

  const renderBanner = (): void => {
    bannerBox.innerHTML = "";
    const banner = store.labBanner;
    if (!banner) return;
    const div = document.createElement("div");
    div.className = `lab-banner lab-banner--${banner.tone}`;
    div.setAttribute("role", banner.tone === "error" ? "alert" : "status");
    const iconSpan = document.createElement("span");
    iconSpan.className = "lab-banner__icon";
    iconSpan.innerHTML = icon(banner.tone === "error" ? "alert" : "check", 18);
    const text = document.createElement("span");
    text.className = "lab-banner__text";
    text.textContent = banner.message;
    const close = document.createElement("button");
    close.type = "button";
    close.className = "icon-btn icon-btn--small";
    close.setAttribute("aria-label", "안내 닫기");
    close.innerHTML = icon("close", 16);
    close.addEventListener("click", () => {
      store.labBanner = null;
      renderBanner();
    });
    div.append(iconSpan, text, close);
    bannerBox.append(div);
  };

  const persistDraft = (): void => {
    store.updateLabDraft(draft);
    store.rememberLabDraft();
  };

  const syncControls = (): void => {
    sliders.rate.value = String(draft.rate);
    sliders.robot.value = String(percent(draft.robotMix));
    sliders.echoMix.value = String(percent(draft.echoMix));
    sliders.echoTime.value = String(Math.round(draft.echoMs));
    sliders.tone.value = String(tone);
    sliders.volume.value = String(percent(draft.volume));

    outputs.rate.textContent = `${draft.rate.toFixed(2)}×`;
    outputs.rate.setAttribute("aria-valuetext", `${draft.rate.toFixed(2)}배`);
    outputs.robot.textContent = `${percent(draft.robotMix)}%`;
    outputs.robot.setAttribute("aria-valuetext", `${percent(draft.robotMix)}%`);
    outputs.echoMix.textContent = `${percent(draft.echoMix)}%`;
    outputs.echoMix.setAttribute("aria-valuetext", `${percent(draft.echoMix)}%`);
    outputs.echoTime.textContent = `${draft.echoMs}ms`;
    outputs.echoTime.setAttribute("aria-valuetext", `${draft.echoMs}밀리초`);
    outputs.tone.textContent = toneText();
    outputs.volume.textContent = `${percent(draft.volume)}%`;
    outputs.volume.setAttribute("aria-valuetext", `${percent(draft.volume)}%`);

    sliders.rate.setAttribute("aria-valuetext", `${draft.rate.toFixed(2)}배`);
    sliders.robot.setAttribute("aria-valuetext", `${percent(draft.robotMix)}%`);
    sliders.echoMix.setAttribute("aria-valuetext", `${percent(draft.echoMix)}%`);
    sliders.echoTime.setAttribute("aria-valuetext", `${draft.echoMs}밀리초`);
    sliders.tone.setAttribute("aria-valuetext", toneText());
    sliders.volume.setAttribute("aria-valuetext", `${percent(draft.volume)}%`);

    const extras = extendedChips(draft);
    if (extras.length > 0) {
      extrasBox.hidden = false;
      extrasBox.innerHTML = `<p><strong>${icon("sparkle", 15)} 프리셋에서 온 확장 효과</strong> ${escapeHtml(extras.join(" · "))}</p><p class="field-hint">이 효과들도 함께 적용되고 공유 링크에 담겨요. 없애려면 ‘값 초기화’를 누르세요.</p>`;
    } else {
      extrasBox.hidden = true;
      extrasBox.innerHTML = "";
    }

    shareUrlInput.value = buildShareUrl(draft, window.location);
    traceBox.innerHTML = signalTrace(draft);
    chipsBox.innerHTML = `<ul class="chip-list">${describeParamChips(draft).map((chip) => `<li>${escapeHtml(chip)}</li>`).join("")}</ul>`;
    linesBox.innerHTML = `<ul class="lab-summary__lines-list">${describeCustomParams(draft).map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`;
  };

  const setBusy = (value: boolean): void => {
    busy = value;
    processingEl.hidden = !value;
    if (applyBtn) {
      applyBtn.setAttribute("aria-busy", value ? "true" : "false");
      applyBtn.setAttribute("aria-disabled", value ? "true" : "false");
      applyBtn.classList.toggle("is-busy", value);
    }
    el.querySelectorAll<HTMLInputElement>(".lab-sliders input, #lab-preset-select, #lab-reset").forEach((control) => {
      control.disabled = value;
    });
  };

  const onSliderInput = (): void => {
    if (busy) return;
    draft = clampParams({
      ...draft,
      rate: Number(sliders.rate.value),
      robotMix: Number(sliders.robot.value) / 100,
      echoMix: Number(sliders.echoMix.value) / 100,
      echoMs: Number(sliders.echoTime.value),
      volume: Number(sliders.volume.value) / 100,
    });
    syncControls();
    persistDraft();
  };

  sliders.rate.addEventListener("input", onSliderInput);
  sliders.robot.addEventListener("input", onSliderInput);
  sliders.echoMix.addEventListener("input", onSliderInput);
  sliders.echoTime.addEventListener("input", onSliderInput);
  sliders.volume.addEventListener("input", onSliderInput);
  sliders.tone.addEventListener("input", () => {
    if (busy) return;
    tone = Number(sliders.tone.value);
    const filters = toneToFilters(tone);
    draft = clampParams({ ...draft, ...filters });
    syncControls();
    persistDraft();
  });

  presetSelect.addEventListener("change", () => {
    if (busy) return;
    const id = presetSelect.value;
    if (!id || !isPresetId(id)) return;
    const preset = getPreset(id);
    draft = normalizeForLab(cloneParams(preset.params));
    tone = filtersToTone(draft);
    // Restore the "choose a preset" placeholder so it remains an action menu.
    presetSelect.value = "";
    syncControls();
    persistDraft();
    announce(`‘${preset.label}’ 프리셋 값을 불러왔어요. 슬라이더를 더 조절하거나 적용해서 들어 보세요.`);
    showToast(`‘${preset.label}’ 프리셋 값을 실험실에 불러왔어요.`, "info", 3000);
  });

  resetBtn.addEventListener("click", () => {
    if (busy) return;
    draft = normalizeForLab(cloneParams(DEFAULT_EFFECT_PARAMS));
    tone = filtersToTone(draft);
    presetSelect.value = "";
    syncControls();
    persistDraft();
    announce("실험실 값을 처음 상태로 되돌렸어요.");
  });

  const applyDraft = async (): Promise<void> => {
    if (busy || destroyed) return;
    const original = store.clip.original;
    if (!original) return;
    const params = clampParams(cloneParams(draft));
    params.echoMs = Math.max(50, params.echoMs);
    // Keep robotHz, bandpass, reverb and chorus fields from loaded presets.
    draft = normalizeForLab(params);
    const token = ++operationToken;
    persistDraft();
    setBusy(true);
    store.clip.processing = true;
    try {
      const rendered = await applyParams(original, params);
      if (token !== operationToken) return;
      if (destroyed) {
        store.clip.processing = false;
        return;
      }
      store.clip.result = rendered;
      store.clip.resultParams = cloneParams(params);
      store.clip.presetId = null;
      store.clip.customParams = cloneParams(params);
      store.clip.processing = false;
      store.labBanner = null;
      store.updateLabDraft(draft);
      navigate("#/result");
    } catch (error) {
      if (token !== operationToken) return;
      store.clip.processing = false;
      setBusy(false);
      if (destroyed) return;
      const message = error instanceof Error ? error.message : EFFECT_ERROR_MESSAGE;
      showToast(message || EFFECT_ERROR_MESSAGE, "error", 6000);
    }
  };

  applyBtn?.addEventListener("click", () => {
    void applyDraft();
  });

  copyBtn.addEventListener("click", () => {
    void (async () => {
      const ok = await copyText(shareUrlInput.value);
      if (ok) {
        showToast("공유 링크를 복사했어요. 효과 설정만 담겨 있고 목소리는 들어 있지 않아요.", "success", 4800);
      } else {
        shareUrlInput.focus();
        shareUrlInput.select();
        showToast("복사가 막혀 있어요. 선택된 링크를 길게 눌러 직접 복사해 주세요.", "info", 4800);
      }
    })();
  });
  shareUrlInput.addEventListener("focus", () => shareUrlInput.select());

  el.querySelector<HTMLButtonElement>("#lab-record")?.addEventListener("click", () => {
    persistDraft();
    void startNewRecordingFlow();
  });
  el.querySelector<HTMLButtonElement>("#lab-upload")?.addEventListener("click", () => {
    persistDraft();
    requestMainFileImport();
  });

  renderBanner();
  syncControls();

  return {
    el,
    destroy() {
      destroyed = true;
      operationToken += 1;
      store.clip.processing = false;
    },
  };
}
