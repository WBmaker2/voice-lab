import { requestMainFileImport, startNewRecordingFlow } from "../app/actions";
import { downloadBlob } from "../audio/download";
import { SETTINGS_CHANGED_EVENT } from "../app/events";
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
  upgradeStoredParams,
} from "../domain/params";
import { RECIPES, recipeDescription, recipeName } from "../domain/recipes";
import { formatFileStamp } from "../domain/format";
import {
  CORE_PRESETS,
  EXTRA_PRESETS,
  getPreset,
  isPresetId,
  presetDescription,
  presetLabel,
} from "../domain/presets";
import type { EffectParams, SavedPreset } from "../domain/types";
import { getLanguage, tr } from "../i18n";
import { MAX_MY_PRESETS, loadMyPresets, saveMyPresets } from "../storage/local";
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
  return describeParamChips(params, getLanguage()).filter((chip) =>
    /밴드패스|Band-pass|리버브|Reverb|합창|Chorus|왜곡|Drive|바디|Body|피치|Pitch/.test(chip),
  );
}

/* Advanced controls use compact integer sliders where 0 means "off". */
const hpToSlider = (hz: number): number => (hz > 0 ? 1 + Math.round((hz - 80) / 10) : 0);
const sliderToHp = (v: number): number => (v <= 0 ? 0 : v >= 113 ? 1200 : 80 + (v - 1) * 10);
const lpToSlider = (hz: number): number => (hz > 0 ? 1 + Math.round((hz - 500) / 100) : 0);
const sliderToLp = (v: number): number => (v <= 0 ? 0 : v >= 116 ? 12000 : 500 + (v - 1) * 100);
const driveToSlider = (drive: number): number => (drive > 0 ? Math.max(1, Math.min(41, Math.round(1 + (drive - 1) * 10))) : 0);
const sliderToDrive = (v: number): number => (v <= 0 ? 0 : Math.min(5, 1 + (v - 1) / 10));

function advancedActiveCount(p: EffectParams): number {
  let count = 0;
  if (p.robotHz !== 45) count += 1;
  if (p.highpassHz > 0) count += 1;
  if (p.lowpassHz > 0) count += 1;
  if (p.bandpassLowHz > 0 || p.bandpassHighHz > 0) count += 1;
  if (p.drive > 0) count += 1;
  if (p.reverbMix > 0) count += 1;
  if (p.chorusMix > 0) count += 1;
  if (Math.abs(p.bodyShift) >= 0.04) count += 1;
  if (Math.abs(p.pitchShift) >= 0.05) count += 1;
  return count;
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

  const en = getLanguage() === "en";
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const presetOptions = (presets: typeof CORE_PRESETS): string =>
    presets
      .map(
        (preset) =>
          `<option value="${preset.id}">${escapeHtml(presetLabel(preset, getLanguage()))} — ${escapeHtml(presetDescription(preset, getLanguage()))}</option>`,
      )
      .join("");

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="${hasClip ? "#/result" : "#/home"}">${icon("arrow-left", 16)} ${hasClip ? tr("변신 결과", "Result") : tr("홈", "Home")}</a>
      <span class="step-tag">STEP 03 · CUSTOM LAB</span>
    </div>

    <header class="page-head">
      <p class="eyebrow">CUSTOM VOICE LAB</p>
      <h1>${tr("목소리의 재료를 직접 조절해요", "Tune the ingredients of a voice")}</h1>
      <p>${tr(
        "속도와 높이, 로봇 변조, 에코, 톤, 음량을 슬라이더로 바꿔 보세요. 만든 설정은 링크로 공유할 수 있고, 링크에는 소리가 아니라 숫자만 담겨요.",
        "Adjust rate and pitch, robot wobble, echo, tone and volume with sliders. Share your recipe as a link that carries only numbers, never sound.",
      )}</p>
    </header>

    <div id="lab-banner" class="lab-banner-slot"></div>

    <div class="lab-layout">
      <section class="panel lab-console" aria-labelledby="lab-console-title">
        <header class="panel-head panel-head--wrap">
          <div>
            <p class="eyebrow">CONTROL DESK</p>
            <h2 id="lab-console-title" class="panel-title">${tr("실험실 콘솔", "Lab console")}</h2>
          </div>
          <div class="lab-preset-load">
            <label for="lab-preset-select">${tr("프리셋 값 불러오기", "Load preset values")}</label>
            <select id="lab-preset-select" class="select-input">
              <option value="">${tr("프리셋 고르기…", "Choose a preset…")}</option>
              <optgroup label="${tr("기본 변신", "Core effects")}">${presetOptions(CORE_PRESETS)}</optgroup>
              <optgroup label="${tr("더 많은 변신", "More effects")}">${presetOptions(EXTRA_PRESETS)}</optgroup>
            </select>
          </div>
        </header>

        ${
          hasClip
            ? ""
            : `<div class="lab-noclip" role="note">
                <span class="lab-noclip__icon">${icon("mic", 22)}</span>
                <div>
                  <strong>${tr("아직 목소리가 없어요", "No voice ready yet")}</strong>
                  <p>${tr(
                    "슬라이더를 먼저 맞춰 둘게요. 목소리를 준비한 뒤 실험실로 돌아와 적용해서 듣기를 누르면 돼요.",
                    "Set the sliders first. Prepare a voice, then return to the Lab and press Apply & listen.",
                  )}</p>
                  <div class="record-action-row">
                    <button type="button" class="btn btn--primary btn--small" id="lab-record">${icon("mic", 17)} ${tr("녹음 시작", "Start recording")}</button>
                    <button type="button" class="btn btn--secondary btn--small" id="lab-upload">${icon("upload", 17)} ${tr("오디오 파일 불러오기", "Load an audio file")}</button>
                  </div>
                </div>
              </div>`
        }

        <div class="lab-sliders">
          <div class="lab-slider">
            <div class="lab-slider__head">
              <label for="lab-rate">${tr("속도 / 높이", "Rate / pitch")}</label>
              <output for="lab-rate" id="out-rate" class="lab-slider__value">1.00×</output>
            </div>
            <input type="range" id="lab-rate" class="range-input" min="0.6" max="1.8" step="0.01" value="${draft.rate}" />
            <div class="lab-slider__scale" aria-hidden="true"><span>${tr("0.60× 느리고 낮게", "0.60× slower & lower")}</span><span>${tr("1.80× 빠르고 높게", "1.80× faster & higher")}</span></div>
            <p class="field-hint">${tr("재생 속도를 바꾸면 높이와 길이가 함께 변해요.", "Changing playback rate changes pitch and length together.")}</p>
          </div>

          <div class="lab-slider">
            <div class="lab-slider__head">
              <label for="lab-robot">${tr("로봇 변조", "Robot wobble")}</label>
              <output for="lab-robot" id="out-robot" class="lab-slider__value">0%</output>
            </div>
            <input type="range" id="lab-robot" class="range-input" min="0" max="100" step="1" value="${percent(draft.robotMix)}" />
            <div class="lab-slider__scale" aria-hidden="true"><span>${tr("0% 끔", "0% off")}</span><span>${tr("100% 강하게", "100% strong")}</span></div>
            <p class="field-hint">${en ? `Makes the amplitude wobble regularly at <span id="lab-robot-hz-label">${draft.robotHz}</span>Hz. Higher values deepen the wobble.` : `진폭을 <span id="lab-robot-hz-label">${draft.robotHz}</span>Hz로 규칙적으로 떨리게 해요. 올릴수록 떨림이 깊어져요.`}</p>
          </div>

          <div class="lab-slider lab-slider--pair">
            <div class="lab-slider__head">
              <label for="lab-echo-mix">${tr("에코", "Echo")}</label>
              <output for="lab-echo-mix" id="out-echo-mix" class="lab-slider__value">0%</output>
            </div>
            <div class="lab-pair">
              <div class="lab-pair__item">
                <input type="range" id="lab-echo-mix" class="range-input" min="0" max="100" step="1" value="${percent(draft.echoMix)}" aria-label="${tr("에코 양", "Echo mix")}" />
                <div class="lab-slider__scale" aria-hidden="true"><span>${tr("0% 끔", "0% off")}</span><span>100%</span></div>
              </div>
              <div class="lab-pair__item">
                <div class="lab-slider__subhead"><label for="lab-echo-time">${tr("에코 시간", "Echo time")}</label><output for="lab-echo-time" id="out-echo-time" class="lab-slider__value lab-slider__value--small">${draft.echoMs}ms</output></div>
                <input type="range" id="lab-echo-time" class="range-input" min="50" max="600" step="5" value="${draft.echoMs}" />
                <div class="lab-slider__scale" aria-hidden="true"><span>${tr("50ms 짧게", "50ms short")}</span><span>${tr("600ms 길게", "600ms long")}</span></div>
              </div>
            </div>
            <p class="field-hint">${tr("에코 양은 메아리의 크기, 에코 시간은 메아리가 돌아오는 간격이에요.", "Echo mix sets the echo loudness; echo time sets how long until it returns.")}</p>
          </div>

          <div class="lab-slider">
            <div class="lab-slider__head">
              <label for="lab-tone">${tr("톤", "Tone")}</label>
              <output for="lab-tone" id="out-tone" class="lab-slider__value">${tr("원래대로", "Flat")}</output>
            </div>
            <input type="range" id="lab-tone" class="range-input range-input--tone" min="-1" max="1" step="0.01" value="${tone}" />
            <div class="lab-slider__scale" aria-hidden="true"><span>${tr("저음 · 높은 소리 줄이기", "Darker · cut highs")}</span><span>${tr("고음 · 낮은 소리 줄이기", "Brighter · cut lows")}</span></div>
            <p class="field-hint">${tr("가운데(0)는 필터를 끄고, 왼쪽은 로우패스·오른쪽은 하이패스 필터를 써요. 고급 효과에서 저역·고역 컷을 따로 맞출 수도 있어요.", "The centre (0) turns filters off; left uses a low-pass filter and right uses a high-pass filter. You can also set low and high cuts separately under Advanced effects.")}</p>
          </div>

          <div class="lab-slider">
            <div class="lab-slider__head">
              <label for="lab-volume">${tr("음량", "Volume")}</label>
              <output for="lab-volume" id="out-volume" class="lab-slider__value">100%</output>
            </div>
            <input type="range" id="lab-volume" class="range-input" min="0" max="100" step="5" value="${percent(draft.volume)}" />
            <div class="lab-slider__scale" aria-hidden="true"><span>${tr("0% 무음", "0% silent")}</span><span>${tr("100% 원래 크기", "100% original")}</span></div>
            <p class="field-hint">${tr("출력 크기만 조절해요. 너무 낮추면 결과가 거의 들리지 않을 수 있어요.", "Adjusts output level only. If set too low, the result may be barely audible.")}</p>
          </div>
        </div>

        <details class="lab-advanced" id="lab-advanced">
          <summary>
            <span class="lab-advanced__title">${icon("settings", 16)} ${tr("고급 효과", "Advanced effects")} <small>${tr("밴드패스 · 리버브 · 합창 · 드라이브", "Band-pass · reverb · chorus · drive")}</small></span>
            <span class="lab-advanced__count" id="adv-count">0</span>
          </summary>
          <div class="lab-advanced__body">
            <p class="field-hint lab-advanced__hint">${tr("프리셋에서 온 확장 효과를 직접 조절해요. 기본 톤 슬라이더를 움직이면 아래 하이패스·로우패스 값이 다시 정해져요. 값은 공유 링크에도 담겨요.", "Fine-tune advanced effects from presets. Moving the basic tone slider resets the high-pass and low-pass values below. Values are included in share links.")}</p>
            <div class="adv-grid">
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-robot-hz">${tr("로봇 진동", "Robot frequency")}</label><output for="adv-robot-hz" id="out-adv-robot-hz" class="lab-slider__value lab-slider__value--small">45Hz</output></div>
                <input type="range" id="adv-robot-hz" class="range-input" min="30" max="80" step="1" value="45" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-highpass">${tr("하이패스(저역 컷)", "High-pass (low cut)")}</label><output for="adv-highpass" id="out-adv-highpass" class="lab-slider__value lab-slider__value--small">끔</output></div>
                <input type="range" id="adv-highpass" class="range-input" min="0" max="113" step="1" value="0" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-lowpass">${tr("로우패스(고역 컷)", "Low-pass (high cut)")}</label><output for="adv-lowpass" id="out-adv-lowpass" class="lab-slider__value lab-slider__value--small">끔</output></div>
                <input type="range" id="adv-lowpass" class="range-input" min="0" max="116" step="1" value="0" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-band-low">${tr("밴드패스 아래", "Band-pass low")}</label><output for="adv-band-low" id="out-adv-band-low" class="lab-slider__value lab-slider__value--small">끔</output></div>
                <input type="range" id="adv-band-low" class="range-input" min="0" max="113" step="1" value="0" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-band-high">${tr("밴드패스 위", "Band-pass high")}</label><output for="adv-band-high" id="out-adv-band-high" class="lab-slider__value lab-slider__value--small">끔</output></div>
                <input type="range" id="adv-band-high" class="range-input" min="0" max="116" step="1" value="0" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-drive">${tr("드라이브(왜곡)", "Drive (distortion)")}</label><output for="adv-drive" id="out-adv-drive" class="lab-slider__value lab-slider__value--small">끔</output></div>
                <input type="range" id="adv-drive" class="range-input" min="0" max="41" step="1" value="0" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-reverb-mix">${tr("리버브 양", "Reverb mix")}</label><output for="adv-reverb-mix" id="out-adv-reverb-mix" class="lab-slider__value lab-slider__value--small">0%</output></div>
                <input type="range" id="adv-reverb-mix" class="range-input" min="0" max="100" step="1" value="0" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-reverb-sec">${tr("리버브 길이", "Reverb length")}</label><output for="adv-reverb-sec" id="out-adv-reverb-sec" class="lab-slider__value lab-slider__value--small">1.5초</output></div>
                <input type="range" id="adv-reverb-sec" class="range-input" min="2" max="40" step="1" value="15" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-chorus-mix">${tr("합창 양", "Chorus mix")}</label><output for="adv-chorus-mix" id="out-adv-chorus-mix" class="lab-slider__value lab-slider__value--small">0%</output></div>
                <input type="range" id="adv-chorus-mix" class="range-input" min="0" max="100" step="1" value="0" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-chorus-cents">${tr("합창 디튠", "Chorus detune")}</label><output for="adv-chorus-cents" id="out-adv-chorus-cents" class="lab-slider__value lab-slider__value--small">16센트</output></div>
                <input type="range" id="adv-chorus-cents" class="range-input" min="0" max="40" step="1" value="16" />
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-body">${tr("몸통 크기(바디)", "Body size (formant EQ)")}</label><output for="adv-body" id="out-adv-body" class="lab-slider__value lab-slider__value--small">${tr("가운데", "Neutral")}</output></div>
                <input type="range" id="adv-body" class="range-input" min="-100" max="100" step="5" value="0" />
                <div class="lab-slider__scale" aria-hidden="true"><span>${tr("크게·따뜻하게", "Bigger · warmer")}</span><span>${tr("작게·가늘게", "Smaller · thinner")}</span></div>
              </div>
              <div class="adv-item">
                <div class="lab-slider__subhead"><label for="adv-pitch">${tr("피치 변조(베타, 반음)", "Pitch shift (beta, semitones)")}</label><output for="adv-pitch" id="out-adv-pitch" class="lab-slider__value lab-slider__value--small">0.0</output></div>
                <input type="range" id="adv-pitch" class="range-input" min="-50" max="50" step="1" value="0" />
                <div class="lab-slider__scale" aria-hidden="true"><span>−5</span><span>+5</span></div>
              </div>
            </div>
            <button type="button" class="btn btn--ghost btn--small" id="adv-clear">${icon("reset", 16)} ${tr("확장 효과 비우기", "Clear advanced effects")}</button>
          </div>
        </details>

        <div class="lab-extras" id="lab-extras" hidden></div>

        <div class="lab-actions">
          <button type="button" class="btn btn--ghost" id="lab-reset">${icon("reset", 17)} ${tr("값 초기화", "Reset values")}</button>
          ${
            hasClip
              ? `<button type="button" class="btn btn--primary btn--hero" id="lab-apply">${icon("play", 20)}<span>${store.settings.visualOnly ? tr("적용하기", "Apply") : tr("적용해서 듣기", "Apply & listen")}</span></button>`
              : ""
          }
          <p class="lab-save-note">${icon("lock", 14)} ${tr("마지막 실험실 설정은 자동으로, 이름 붙인 내 설정은 최대 5개까지 이 브라우저에 기억해요. 오디오는 저장하지 않아요.", "The last Lab recipe is remembered automatically, and up to five named recipes are kept in this browser. Audio is never stored.")}</p>
        </div>
        <p class="processing-line" id="lab-processing" hidden><span class="spinner" aria-hidden="true"></span> ${tr("목소리에 설정을 적용하고 있어요…", "Applying the recipe to your voice…")}</p>
      </section>

      <aside class="lab-side">
        <section class="panel lab-summary" aria-labelledby="lab-summary-title">
          <header class="panel-head panel-head--stack">
            <div>
              <p class="eyebrow">LIVE SUMMARY</p>
              <h2 id="lab-summary-title" class="panel-title">${tr("지금 설정", "Current recipe")}</h2>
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
              <h2 id="share-title" class="panel-title panel-title--small">${icon("link", 18)} ${tr("설정 링크 공유", "Share recipe link")}</h2>
            </div>
          </header>
          <p class="share-note">${tr("효과 숫자만 링크에 담겨요. 내 목소리나 녹음 파일은 절대 들어가지 않아요.", "Only effect numbers go into the link. Your voice and audio files are never included.")}</p>
          <label class="visually-hidden" for="lab-share-url">${tr("공유 링크", "Share link")}</label>
          <input type="text" id="lab-share-url" class="share-url" readonly spellcheck="false" />
          <div class="share-actions">
            <button type="button" class="btn btn--secondary btn--small" id="lab-copy">${icon(canShare ? "link" : "copy", 16)} ${canShare ? tr("링크 공유", "Share link") : tr("링크 복사", "Copy link")}</button>
            <span class="field-hint">${tr("링크를 연 사람은 자기 목소리로 같은 설정을 적용해 볼 수 있어요.", "Anyone who opens the link can apply the same recipe to their own voice.")}</span>
          </div>
        </section>

        <section class="panel my-presets-panel" aria-labelledby="my-presets-title">
          <header class="panel-head panel-head--stack">
            <div>
              <p class="eyebrow">MY RECIPES</p>
              <h2 id="my-presets-title" class="panel-title panel-title--small">${icon("book", 18)} ${tr("내 설정", "My recipes")}</h2>
            </div>
          </header>
          <p class="share-note">${tr(`지금 슬라이더 값에 이름을 붙여 이 브라우저에 최대 ${MAX_MY_PRESETS}개까지 저장해요. 오디오는 저장하지 않아요.`, `Name the current slider values and save up to ${MAX_MY_PRESETS} recipes in this browser. Audio is never stored.`)}</p>
          <div class="my-preset-save">
            <label class="visually-hidden" for="lab-my-name">${tr("저장할 설정 이름", "Recipe name")}</label>
            <input type="text" id="lab-my-name" class="text-input" maxlength="30" placeholder="${tr("예: 우리 모둠 로봇", "e.g. Team Robot")}" autocomplete="off" />
            <button type="button" class="btn btn--secondary btn--small" id="lab-my-save">${icon("pin", 16)} ${tr("저장", "Save")}</button>
          </div>
          <div id="lab-my-list" class="my-preset-list"></div>
          <div class="my-preset-transfer">
            <button type="button" class="btn btn--ghost btn--small" id="lab-my-export">${icon("download", 15)} ${tr("JSON 내보내기", "Export JSON")}</button>
            <button type="button" class="btn btn--ghost btn--small" id="lab-my-import-btn">${icon("upload", 15)} ${tr("JSON 가져오기", "Import JSON")}</button>
            <input type="file" id="lab-my-import" class="visually-hidden" accept="application/json,.json" tabindex="-1" aria-hidden="true" />
          </div>
          <p class="field-hint">${tr("내보낸 파일에는 효과 숫자만 담겨요. 다른 기기에서 가져와도 오디오는 함께 가지 않아요.", "Exported files contain effect numbers only. Audio is never included when you import them on another device.")}</p>
        </section>
      </aside>
    </div>

    <section class="panel lab-recipes" id="lab-recipes" aria-labelledby="lab-recipes-title">
      <header class="panel-head panel-head--wrap">
        <div>
          <p class="eyebrow">RECIPE LIBRARY</p>
          <h2 id="lab-recipes-title" class="panel-title">${icon("book", 18)} ${tr("실험 레시피 카드", "Experiment recipe cards")}</h2>
        </div>
        <p class="picker-note">${tr("고급 효과까지 미리 맞춰 둔 여덟 가지 레시피예요. 실험실에서 열어 더 조절하거나 내 설정에 복사해 보세요.", "Eight ready-made recipes using advanced effects. Open one in the Lab to tweak it, or copy it to My recipes.")}</p>
      </header>
      <div class="recipe-grid">
        ${RECIPES.map((recipe) => {
          const chips = describeParamChips(recipe.params, getLanguage()).slice(0, 3);
          return `
          <article class="recipe-card" data-accent="${recipe.accentCode}">
            <header class="recipe-card__head">
              <span class="recipe-card__icon">${icon(recipe.icon, 18)}</span>
              <strong>${escapeHtml(recipeName(recipe, getLanguage()))}</strong>
            </header>
            <p class="recipe-card__desc">${escapeHtml(recipeDescription(recipe, getLanguage()))}</p>
            <ul class="chip-list recipe-card__chips">${chips.map((chip) => `<li>${escapeHtml(chip)}</li>`).join("")}</ul>
            <div class="recipe-card__actions">
              <button type="button" class="btn btn--secondary btn--small" data-recipe-open="${recipe.id}">${icon("flask", 15)} ${tr("실험실에서 열기", "Open in Lab")}</button>
              <button type="button" class="btn btn--ghost btn--small" data-recipe-copy="${recipe.id}">${icon("pin", 15)} ${tr("내 설정에 복사", "Copy to My recipes")}</button>
            </div>
          </article>`;
        }).join("")}
      </div>
    </section>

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
  const advDetails = qs<HTMLDetailsElement>(el, "#lab-advanced");
  const advCount = qs<HTMLElement>(el, "#adv-count");
  const advClearBtn = qs<HTMLButtonElement>(el, "#adv-clear");
  const adv = {
    robotHz: { input: qs<HTMLInputElement>(el, "#adv-robot-hz"), out: qs<HTMLOutputElement>(el, "#out-adv-robot-hz") },
    highpass: { input: qs<HTMLInputElement>(el, "#adv-highpass"), out: qs<HTMLOutputElement>(el, "#out-adv-highpass") },
    lowpass: { input: qs<HTMLInputElement>(el, "#adv-lowpass"), out: qs<HTMLOutputElement>(el, "#out-adv-lowpass") },
    bandLow: { input: qs<HTMLInputElement>(el, "#adv-band-low"), out: qs<HTMLOutputElement>(el, "#out-adv-band-low") },
    bandHigh: { input: qs<HTMLInputElement>(el, "#adv-band-high"), out: qs<HTMLOutputElement>(el, "#out-adv-band-high") },
    drive: { input: qs<HTMLInputElement>(el, "#adv-drive"), out: qs<HTMLOutputElement>(el, "#out-adv-drive") },
    reverbMix: { input: qs<HTMLInputElement>(el, "#adv-reverb-mix"), out: qs<HTMLOutputElement>(el, "#out-adv-reverb-mix") },
    reverbSec: { input: qs<HTMLInputElement>(el, "#adv-reverb-sec"), out: qs<HTMLOutputElement>(el, "#out-adv-reverb-sec") },
    chorusMix: { input: qs<HTMLInputElement>(el, "#adv-chorus-mix"), out: qs<HTMLOutputElement>(el, "#out-adv-chorus-mix") },
    chorusCents: { input: qs<HTMLInputElement>(el, "#adv-chorus-cents"), out: qs<HTMLOutputElement>(el, "#out-adv-chorus-cents") },
    body: { input: qs<HTMLInputElement>(el, "#adv-body"), out: qs<HTMLOutputElement>(el, "#out-adv-body") },
    pitch: { input: qs<HTMLInputElement>(el, "#adv-pitch"), out: qs<HTMLOutputElement>(el, "#out-adv-pitch") },
  };
  const myNameInput = qs<HTMLInputElement>(el, "#lab-my-name");
  const mySaveBtn = qs<HTMLButtonElement>(el, "#lab-my-save");
  const myListBox = qs<HTMLElement>(el, "#lab-my-list");
  const robotHzLabel = qs<HTMLElement>(el, "#lab-robot-hz-label");
  let myPresets: SavedPreset[] = loadMyPresets();

  const announce = (message: string): void => {
    live.textContent = "";
    window.setTimeout(() => {
      if (!destroyed) live.textContent = message;
    }, 30);
  };

  const toneText = (): string => {
    if (draft.highpassHz > 0 && draft.lowpassHz > 0) {
      return en
        ? `High-pass ${draft.highpassHz} + low-pass ${draft.lowpassHz}Hz`
        : `하이패스 ${draft.highpassHz} + 로우패스 ${draft.lowpassHz}Hz`;
    }
    if (draft.highpassHz > 0) return en ? `+${tone.toFixed(2)} · high-pass ${draft.highpassHz}Hz` : `+${tone.toFixed(2)} · 하이패스 ${draft.highpassHz}Hz`;
    if (draft.lowpassHz > 0) return en ? `${tone.toFixed(2)} · low-pass ${draft.lowpassHz}Hz` : `${tone.toFixed(2)} · 로우패스 ${draft.lowpassHz}Hz`;
    return tr("원래대로", "Flat");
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
    close.setAttribute("aria-label", tr("안내 닫기", "Dismiss notice"));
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
    outputs.robot.textContent = `${percent(draft.robotMix)}%`;
    outputs.echoMix.textContent = `${percent(draft.echoMix)}%`;
    outputs.echoTime.textContent = `${draft.echoMs}ms`;
    outputs.tone.textContent = toneText();
    outputs.volume.textContent = `${percent(draft.volume)}%`;

    sliders.rate.setAttribute("aria-valuetext", en ? `${draft.rate.toFixed(2)}×` : `${draft.rate.toFixed(2)}배`);
    sliders.robot.setAttribute("aria-valuetext", `${percent(draft.robotMix)}%`);
    sliders.echoMix.setAttribute("aria-valuetext", `${percent(draft.echoMix)}%`);
    sliders.echoTime.setAttribute("aria-valuetext", en ? `${draft.echoMs} milliseconds` : `${draft.echoMs}밀리초`);
    sliders.tone.setAttribute("aria-valuetext", toneText());
    sliders.volume.setAttribute("aria-valuetext", `${percent(draft.volume)}%`);
    robotHzLabel.textContent = String(draft.robotHz);

    // Advanced effects panel
    adv.robotHz.input.value = String(draft.robotHz);
    adv.robotHz.out.textContent = `${draft.robotHz}Hz`;
    adv.robotHz.input.setAttribute("aria-valuetext", en ? `${draft.robotHz} hertz` : `${draft.robotHz}헤르츠`);
    adv.highpass.input.value = String(hpToSlider(draft.highpassHz));
    adv.highpass.out.textContent = draft.highpassHz > 0 ? `${draft.highpassHz}Hz` : tr("끔", "Off");
    adv.highpass.input.setAttribute("aria-valuetext", draft.highpassHz > 0 ? (en ? `${draft.highpassHz} hertz` : `${draft.highpassHz}헤르츠`) : tr("꺼짐", "Off"));
    adv.lowpass.input.value = String(lpToSlider(draft.lowpassHz));
    adv.lowpass.out.textContent = draft.lowpassHz > 0 ? `${draft.lowpassHz}Hz` : tr("끔", "Off");
    adv.lowpass.input.setAttribute("aria-valuetext", draft.lowpassHz > 0 ? (en ? `${draft.lowpassHz} hertz` : `${draft.lowpassHz}헤르츠`) : tr("꺼짐", "Off"));
    adv.bandLow.input.value = String(hpToSlider(draft.bandpassLowHz));
    adv.bandLow.out.textContent = draft.bandpassLowHz > 0 ? `${draft.bandpassLowHz}Hz` : tr("끔", "Off");
    adv.bandHigh.input.value = String(lpToSlider(draft.bandpassHighHz));
    adv.bandHigh.out.textContent = draft.bandpassHighHz > 0 ? `${draft.bandpassHighHz}Hz` : tr("끔", "Off");
    adv.drive.input.value = String(driveToSlider(draft.drive));
    adv.drive.out.textContent = draft.drive > 0 ? `${Number(draft.drive.toFixed(2))}` : tr("끔", "Off");
    adv.reverbMix.input.value = String(percent(draft.reverbMix));
    adv.reverbMix.out.textContent = `${percent(draft.reverbMix)}%`;
    adv.reverbSec.input.value = String(Math.round(draft.reverbSec * 10));
    adv.reverbSec.out.textContent = en ? `${Number(draft.reverbSec.toFixed(1))}s` : `${Number(draft.reverbSec.toFixed(1))}초`;
    adv.chorusMix.input.value = String(percent(draft.chorusMix));
    adv.chorusMix.out.textContent = `${percent(draft.chorusMix)}%`;
    adv.chorusCents.input.value = String(Math.round(draft.chorusCents));
    adv.chorusCents.out.textContent = en ? `${Math.round(draft.chorusCents)} cents` : `${Math.round(draft.chorusCents)}센트`;
    adv.body.input.value = String(Math.round(draft.bodyShift * 100));
    const bodyPercent = Math.abs(Math.round(draft.bodyShift * 100));
    adv.body.out.textContent =
      bodyPercent < 4
        ? tr("가운데", "Neutral")
        : draft.bodyShift < 0
          ? en ? `Bigger ${bodyPercent}%` : `크게 ${bodyPercent}%`
          : en ? `Smaller ${bodyPercent}%` : `작게 ${bodyPercent}%`;
    adv.body.input.setAttribute("aria-valuetext", adv.body.out.textContent);
    adv.pitch.input.value = String(Math.round(draft.pitchShift * 10));
    adv.pitch.out.textContent = `${draft.pitchShift > 0 ? "+" : ""}${draft.pitchShift.toFixed(1)}`;
    adv.pitch.input.setAttribute(
      "aria-valuetext",
      en
        ? `${draft.pitchShift > 0 ? "plus " : ""}${Math.abs(draft.pitchShift).toFixed(1)} semitones`
        : `${draft.pitchShift > 0 ? "플러스 " : ""}${Math.abs(draft.pitchShift).toFixed(1)}반음`,
    );
    const activeAdv = advancedActiveCount(draft);
    advCount.textContent = en ? `${activeAdv} active` : `${activeAdv}개 사용 중`;
    advCount.classList.toggle("is-active", activeAdv > 0);
    if (activeAdv > 0) advDetails.open = true;

    const extras = extendedChips(draft);
    if (extras.length > 0) {
      extrasBox.hidden = false;
      extrasBox.innerHTML = en
        ? `<p><strong>${icon("sparkle", 15)} Advanced effects in this recipe</strong> ${escapeHtml(extras.join(" · "))}</p><p class="field-hint">These are applied and shared too. Use Reset values to clear them.</p>`
        : `<p><strong>${icon("sparkle", 15)} 프리셋에서 온 확장 효과</strong> ${escapeHtml(extras.join(" · "))}</p><p class="field-hint">이 효과들도 함께 적용되고 공유 링크에 담겨요. 없애려면 ‘값 초기화’를 누르세요.</p>`;
    } else {
      extrasBox.hidden = true;
      extrasBox.innerHTML = "";
    }

    shareUrlInput.value = buildShareUrl(draft, window.location);
    traceBox.innerHTML = signalTrace(draft);
    const lang = getLanguage();
    chipsBox.innerHTML = `<ul class="chip-list">${describeParamChips(draft, lang).map((chip) => `<li>${escapeHtml(chip)}</li>`).join("")}</ul>`;
    linesBox.innerHTML = `<ul class="lab-summary__lines-list">${describeCustomParams(draft, lang).map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`;
  };

  const setBusy = (value: boolean): void => {
    busy = value;
    processingEl.hidden = !value;
    if (applyBtn) {
      applyBtn.setAttribute("aria-busy", value ? "true" : "false");
      applyBtn.setAttribute("aria-disabled", value ? "true" : "false");
      applyBtn.classList.toggle("is-busy", value);
    }
    el.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
      ".lab-sliders input, .lab-advanced input, #lab-preset-select, #lab-reset, #adv-clear, #lab-my-save, #lab-my-name",
    ).forEach((control) => {
      control.disabled = value;
    });
  };

  const renderMyPresets = (): void => {
    myListBox.replaceChildren();
    if (myPresets.length === 0) {
      const empty = document.createElement("p");
      empty.className = "field-hint";
      empty.textContent = tr("아직 저장한 설정이 없어요. 지금 값을 이름 붙여 저장해 보세요.", "No saved recipes yet. Name the current values and save one.");
      myListBox.append(empty);
      return;
    }
    myPresets.forEach((saved, index) => {
      const row = document.createElement("div");
      row.className = "my-preset-row";
      const info = document.createElement("div");
      info.className = "my-preset-info";
      const name = document.createElement("strong");
      name.textContent = saved.name;
      const meta = document.createElement("span");
      meta.textContent = describeParamChips(saved.params, getLanguage()).slice(0, 3).join(" · ");
      info.append(name, meta);
      const actions = document.createElement("div");
      actions.className = "my-preset-actions";
      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "btn btn--secondary btn--small";
      loadBtn.textContent = tr("불러오기", "Load");
      loadBtn.setAttribute("aria-label", tr(`${saved.name} 설정 불러오기`, `Load recipe ${saved.name}`));
      loadBtn.addEventListener("click", () => {
        if (busy) return;
        draft = normalizeForLab(cloneParams(saved.params));
        tone = filtersToTone(draft);
        presetSelect.value = "";
        syncControls();
        persistDraft();
        announce(en ? `Loaded the “${saved.name}” recipe. Adjust it further or apply it to listen.` : `‘${saved.name}’ 설정을 불러왔어요. 슬라이더를 더 조절하거나 적용해서 들어 보세요.`);
        showToast(en ? `Loaded the “${saved.name}” recipe.` : `‘${saved.name}’ 설정을 불러왔어요.`, "info", 3000);
      });
      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn--ghost btn--small";
      deleteBtn.textContent = tr("삭제", "Delete");
      deleteBtn.setAttribute("aria-label", tr(`${saved.name} 설정 삭제`, `Delete recipe ${saved.name}`));
      deleteBtn.addEventListener("click", () => {
        if (busy) return;
        const next = myPresets.filter((_, i) => i !== index);
        saveMyPresets(next);
        myPresets = next;
        renderMyPresets();
        announce(en ? `Deleted the “${saved.name}” recipe.` : `‘${saved.name}’ 설정을 삭제했어요.`);
      });
      actions.append(loadBtn, deleteBtn);
      row.append(info, actions);
      myListBox.append(row);
    });
  };

  const saveMyPreset = (): void => {
    if (busy) return;
    const name = myNameInput.value.trim().replace(/\s+/g, " ").slice(0, 30) || tr(`내 설정 ${myPresets.length + 1}`, `My recipe ${myPresets.length + 1}`);
    const next = [...myPresets];
    const duplicate = next.findIndex((preset) => preset.name === name);
    const entry: SavedPreset = { name, params: normalizeForLab(cloneParams(draft)) };
    if (duplicate >= 0) {
      next[duplicate] = entry;
    } else if (next.length >= MAX_MY_PRESETS) {
      showToast(
        en
          ? `You can save up to ${MAX_MY_PRESETS} recipes. Delete one and try again.`
          : `내 설정은 최대 ${MAX_MY_PRESETS}개까지 저장할 수 있어요. 하나를 삭제하고 다시 저장해 주세요.`,
        "info",
        4200,
      );
      return;
    } else {
      next.push(entry);
    }
    if (!saveMyPresets(next)) {
      showToast(tr("브라우저 저장소를 쓸 수 없어 설정을 저장하지 못했어요.", "Browser storage is unavailable, so the recipe could not be saved."), "error", 4200);
      return;
    }
    myPresets = next;
    myNameInput.value = "";
    renderMyPresets();
    announce(en ? `Saved the “${name}” recipe to My recipes.` : `‘${name}’ 설정을 내 설정에 저장했어요.`);
    showToast(en ? `Saved “${name}” in this browser. Audio is never stored.` : `‘${name}’ 설정을 이 브라우저에 저장했어요. 오디오는 저장하지 않아요.`, "success", 3600);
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

  const onAdvancedInput = (): void => {
    if (busy) return;
    let bandLow = sliderToHp(Number(adv.bandLow.input.value));
    let bandHigh = sliderToLp(Number(adv.bandHigh.input.value));
    if (bandLow > 0 && bandHigh > 0 && bandHigh <= bandLow) {
      bandHigh = Math.min(12000, bandLow + 500);
    }
    if (bandHigh > 0 && bandLow > 0 && bandLow >= bandHigh) {
      bandLow = Math.max(80, bandHigh - 500);
    }
    draft = clampParams({
      ...draft,
      robotHz: Number(adv.robotHz.input.value),
      highpassHz: sliderToHp(Number(adv.highpass.input.value)),
      lowpassHz: sliderToLp(Number(adv.lowpass.input.value)),
      bandpassLowHz: bandLow,
      bandpassHighHz: bandHigh,
      drive: sliderToDrive(Number(adv.drive.input.value)),
      reverbMix: Number(adv.reverbMix.input.value) / 100,
      reverbSec: Number(adv.reverbSec.input.value) / 10,
      chorusMix: Number(adv.chorusMix.input.value) / 100,
      chorusCents: Number(adv.chorusCents.input.value),
      bodyShift: Number(adv.body.input.value) / 100,
      pitchShift: Number(adv.pitch.input.value) / 10,
    });
    tone = filtersToTone(draft);
    syncControls();
    persistDraft();
  };
  for (const item of Object.values(adv)) item.input.addEventListener("input", onAdvancedInput);
  advClearBtn.addEventListener("click", () => {
    if (busy) return;
    draft = clampParams({
      ...draft,
      robotHz: 45,
      highpassHz: 0,
      lowpassHz: 0,
      bandpassLowHz: 0,
      bandpassHighHz: 0,
      drive: 0,
      reverbMix: 0,
      reverbSec: 1.5,
      chorusMix: 0,
      chorusCents: 16,
      bodyShift: 0,
      pitchShift: 0,
    });
    tone = filtersToTone(draft);
    syncControls();
    persistDraft();
    announce(tr("확장 효과를 모두 비웠어요. 속도·로봇 양·에코·음량은 그대로예요.", "Cleared all advanced effects. Rate, robot depth, echo and volume stay the same."));
  });
  mySaveBtn.addEventListener("click", saveMyPreset);
  myNameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveMyPreset();
    }
  });

  const importInput = qs<HTMLInputElement>(el, "#lab-my-import");
  const exportBtn = qs<HTMLButtonElement>(el, "#lab-my-export");
  const importBtn = qs<HTMLButtonElement>(el, "#lab-my-import-btn");
  exportBtn.addEventListener("click", () => {
    if (myPresets.length === 0) {
      showToast(tr("내보낼 내 설정이 없어요. 먼저 설정을 저장해 주세요.", "No saved recipes to export yet. Save a recipe first."), "info", 3200);
      return;
    }
    const payload = { app: "voice-lab", version: 1, presets: myPresets };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const filename = `voice-lab_recipes_${formatFileStamp()}.json`;
    downloadBlob(blob, filename);
    showToast(en ? `Exported recipes: ${filename}` : `내 설정을 내보냈어요: ${filename}`, "success", 4200);
  });
  importBtn.addEventListener("click", () => {
    importInput.value = "";
    importInput.click();
  });
  importInput.addEventListener("change", () => {
    void (async () => {
      const file = importInput.files && importInput.files[0];
      importInput.value = "";
      if (!file) return;
      try {
        const parsed: unknown = JSON.parse(await file.text());
        const candidates: unknown[] = Array.isArray(parsed)
          ? parsed
          : parsed && typeof parsed === "object" && Array.isArray((parsed as { presets?: unknown }).presets)
            ? ((parsed as { presets: unknown[] }).presets)
            : [];
        const valid: SavedPreset[] = [];
        for (const item of candidates.slice(0, 20)) {
          if (!item || typeof item !== "object") continue;
          const record = item as { name?: unknown; params?: unknown };
          const params = upgradeStoredParams(record.params);
          if (!params) continue;
          const rawName = typeof record.name === "string" ? record.name.trim().slice(0, 30) : "";
          valid.push({ name: rawName || `가져온 설정 ${valid.length + 1}`, params });
        }
        if (valid.length === 0) throw new Error("no valid recipes");
        const merged = [...myPresets];
        let skipped = 0;
        for (const entry of valid) {
          const existing = merged.findIndex((item) => item.name === entry.name);
          if (existing >= 0) merged[existing] = entry;
          else if (merged.length < MAX_MY_PRESETS) merged.push(entry);
          else skipped += 1;
        }
        if (!saveMyPresets(merged)) throw new Error("storage failed");
        myPresets = merged;
        renderMyPresets();
        announce(en ? `Imported ${valid.length - skipped} recipes.` : `내 설정 ${valid.length - skipped}개를 가져왔어요.`);
        showToast(
          en
            ? `Imported ${valid.length - skipped} recipes${skipped > 0 ? ` (${skipped} skipped: limit ${MAX_MY_PRESETS})` : ""}.`
            : `내 설정 ${valid.length - skipped}개를 가져왔어요${skipped > 0 ? ` (최대 ${MAX_MY_PRESETS}개라 ${skipped}개는 건너뜀)` : ""}.`,
          "success",
          4200,
        );
      } catch {
        showToast(tr("JSON 파일을 읽지 못했어요. Voice Lab에서 내보낸 파일인지 확인해 주세요.", "Could not read the JSON file. Check that it was exported from Voice Lab."), "error", 4600);
      }
    })();
  });

  el.querySelectorAll<HTMLButtonElement>("[data-recipe-open]").forEach((button) => {
    button.addEventListener("click", () => {
      if (busy) return;
      const recipe = RECIPES.find((item) => item.id === button.dataset.recipeOpen);
      if (!recipe) return;
      draft = normalizeForLab(cloneParams(recipe.params));
      tone = filtersToTone(draft);
      presetSelect.value = "";
      syncControls();
      persistDraft();
      const name = recipeName(recipe, getLanguage());
      store.labBanner = {
        tone: "info",
        message: en
          ? `Opened the “${name}” recipe in the console. Adjust it or apply it to your voice.`
          : `‘${name}’ 레시피를 콘솔에 열었어요. 슬라이더를 더 조절하거나 목소리에 적용해 보세요.`,
      };
      renderBanner();
      announce(en ? `Opened the ${name} recipe.` : `‘${name}’ 레시피를 열었어요.`);
    });
  });
  el.querySelectorAll<HTMLButtonElement>("[data-recipe-copy]").forEach((button) => {
    button.addEventListener("click", () => {
      if (busy) return;
      const recipe = RECIPES.find((item) => item.id === button.dataset.recipeCopy);
      if (!recipe) return;
      const name = recipeName(recipe, getLanguage());
      const entry: SavedPreset = { name: name.slice(0, 30), params: normalizeForLab(cloneParams(recipe.params)) };
      const next = [...myPresets];
      const duplicate = next.findIndex((preset) => preset.name === entry.name);
      if (duplicate >= 0) next[duplicate] = entry;
      else if (next.length >= MAX_MY_PRESETS) {
        showToast(
          en
            ? `You can save up to ${MAX_MY_PRESETS} recipes. Delete one and try again.`
            : `내 설정은 최대 ${MAX_MY_PRESETS}개까지 저장할 수 있어요. 하나를 삭제하고 다시 저장해 주세요.`,
          "info",
          4200,
        );
        return;
      } else next.push(entry);
      if (!saveMyPresets(next)) {
        showToast(tr("브라우저 저장소를 쓸 수 없어 저장하지 못했어요.", "Browser storage is unavailable, so the recipe could not be saved."), "error", 4200);
        return;
      }
      myPresets = next;
      renderMyPresets();
      announce(en ? `Copied “${name}” to My recipes.` : `‘${name}’ 레시피를 내 설정에 복사했어요.`);
      showToast(en ? `Copied “${name}” to My recipes.` : `‘${name}’ 레시피를 내 설정에 복사했어요.`, "success", 3400);
    });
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
    const presetName = presetLabel(preset, getLanguage());
    announce(en ? `Loaded the “${presetName}” preset. Adjust it further or apply it to listen.` : `‘${preset.label}’ 프리셋 값을 불러왔어요. 슬라이더를 더 조절하거나 적용해서 들어 보세요.`);
    showToast(en ? `Loaded the “${presetName}” preset into the Lab.` : `‘${preset.label}’ 프리셋 값을 실험실에 불러왔어요.`, "info", 3000);
  });

  resetBtn.addEventListener("click", () => {
    if (busy) return;
    draft = normalizeForLab(cloneParams(DEFAULT_EFFECT_PARAMS));
    tone = filtersToTone(draft);
    presetSelect.value = "";
    syncControls();
    persistDraft();
    announce(tr("실험실 값을 처음 상태로 되돌렸어요.", "Lab values were reset."));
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
      store.clip.presetId = null;
      store.clip.customParams = cloneParams(params);
      store.clip.processing = false;
      store.prediction = null;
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
      if (canShare) {
        try {
          await navigator.share({ title: "Voice Lab recipe", url: shareUrlInput.value });
          showToast(tr("공유 창을 열었어요. 효과 설정만 담겨 있고 목소리는 들어 있지 않아요.", "Share sheet opened. The link contains effect settings only, never your voice."), "success", 4200);
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      const ok = await copyText(shareUrlInput.value);
      if (ok) {
        showToast(tr("공유 링크를 복사했어요. 효과 설정만 담겨 있고 목소리는 들어 있지 않아요.", "Share link copied. It contains only effect settings and no voice."), "success", 4800);
      } else {
        shareUrlInput.focus();
        shareUrlInput.select();
        showToast(tr("복사가 막혀 있어요. 선택된 링크를 길게 눌러 직접 복사해 주세요.", "Copying is blocked. Press and hold the selected link to copy it manually."), "info", 4800);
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

  const onSettingsChanged = (): void => {
    // Settings reset removes saved recipes from localStorage; refresh the list.
    const latest = loadMyPresets();
    if (JSON.stringify(latest) !== JSON.stringify(myPresets)) {
      myPresets = latest;
      renderMyPresets();
    }
  };
  window.addEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);

  renderBanner();
  renderMyPresets();
  syncControls();

  return {
    el,
    destroy() {
      destroyed = true;
      operationToken += 1;
      store.clip.processing = false;
      window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettingsChanged);
    },
  };
}
