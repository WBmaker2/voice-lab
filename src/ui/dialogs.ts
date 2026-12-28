import { SETTINGS_CHANGED_EVENT } from "../app/events";
import type { AppStore } from "../app/store";
import type { Language, Settings, Theme } from "../domain/types";
import { tr } from "../i18n";
import { icon } from "./icons";
import { showToast } from "./toast";

export type ConfirmOptions = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
};

let storeRef: AppStore | null = null;
let updatesPopulated = false;

function closeOnBackdrop(dialog: HTMLDialogElement): void {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}

function emitSettingsChanged(settings: Settings): void {
  window.dispatchEvent(new CustomEvent<Settings>(SETTINGS_CHANGED_EVENT, { detail: { ...settings } }));
}

/* ------------------------------------------------------------------ */
/* Settings dialog                                                     */
/* ------------------------------------------------------------------ */

function settingsMarkup(): string {
  const volumeTitle = tr("재생 볼륨", "Playback volume");
  return `
    <div class="dialog__panel settings-panel">
      <header class="dialog__head">
        <div>
          <p class="eyebrow">SETTINGS</p>
          <h2 id="settings-title" class="dialog__title" tabindex="-1">${tr("설정", "Settings")}</h2>
        </div>
        <button type="button" class="icon-btn" data-close-dialog aria-label="${tr("설정 닫기", "Close settings")}">${icon("close", 20)}</button>
      </header>

      <form id="settings-form" class="settings-form" novalidate>
        <fieldset class="field-group">
          <legend>${tr("최대 녹음 길이", "Maximum recording length")}</legend>
          <div class="segmented" role="presentation">
            <label class="segment">
              <input type="radio" name="max-record" value="5" id="settings-max-5" />
              <span>${tr("5초", "5 sec")}</span>
            </label>
            <label class="segment">
              <input type="radio" name="max-record" value="10" id="settings-max-10" />
              <span>${tr("10초", "10 sec")}</span>
            </label>
          </div>
          <p class="field-hint" id="settings-max-hint">${tr(
            "다음 녹음과 파일 불러오기부터 적용돼요. 길게 녹음해도 이 길이에서 잘려요.",
            "Applies to the next recording or import. Longer takes are trimmed to this length.",
          )}</p>
        </fieldset>

        <div class="field-group">
          <div class="field-row">
            <label for="settings-volume">${volumeTitle}</label>
            <output for="settings-volume" id="settings-volume-output" class="field-value">70%</output>
          </div>
          <input type="range" id="settings-volume" class="range-input" min="0" max="100" step="5" value="70" />
          <p class="field-hint">${tr(
            "듣기 버튼으로 재생할 때의 소리 크기예요. 효과 처리에는 영향을 주지 않아요.",
            "Sets how loud playback is when you press a listening button. It does not change effect processing.",
          )}</p>
        </div>

        <fieldset class="field-group">
          <legend>${tr("테마", "Theme")}</legend>
          <div class="segmented segmented--wide" role="presentation">
            <label class="segment">
              <input type="radio" name="theme" value="dark" id="settings-theme-dark" />
              <span>${icon("sparkle", 16)} ${tr("어둡게", "Dark")}</span>
            </label>
            <label class="segment">
              <input type="radio" name="theme" value="light" id="settings-theme-light" />
              <span>${icon("lightbulb", 16)} ${tr("밝게", "Light")}</span>
            </label>
          </div>
        </fieldset>

        <fieldset class="field-group">
          <legend>${tr("언어", "Language")}</legend>
          <div class="segmented segmented--wide" role="presentation">
            <label class="segment">
              <input type="radio" name="language" value="ko" id="settings-lang-ko" />
              <span>한국어</span>
            </label>
            <label class="segment">
              <input type="radio" name="language" value="en" id="settings-lang-en" />
              <span>English</span>
            </label>
          </div>
          <p class="field-hint">${tr(
            "주요 화면과 활동 카드가 영어로 바뀌어요. 일부 긴 도움말과 대화 장면 안내는 한국어로 남아요.",
            "Translates the main screens and activity cards into English. Some long help text and dialogue notices remain in Korean.",
          )}</p>
        </fieldset>

        <div class="field-group">
          <div class="settings-toggle-list">
            <label class="check-row" for="settings-auto-level">
              <input type="checkbox" id="settings-auto-level" />
              <span>
                <strong>${tr("자동 음량 맞춤", "Auto loudness match")}</strong>
                <small>${tr(
                  "효과마다 들리는 크기를 비슷하게 맞춰요. 피크는 항상 -1dBFS 아래로 지켜요.",
                  "Keeps the perceived loudness of effects consistent while always staying below -1dBFS peak.",
                )}</small>
              </span>
            </label>
            <label class="check-row" for="settings-visual-only">
              <input type="checkbox" id="settings-visual-only" />
              <span>
                <strong>${tr("시각 비교 모드 (조용한 실험실)", "Visual-only mode (quiet lab)")}</strong>
                <small>${tr(
                  "소리를 재생하지 않고 파형·주파수 지도·수치·원리 카드로만 비교해요. WAV 저장은 그대로 돼요.",
                  "No sound is played. Compare with waveforms, frequency maps, numbers and explanations. Saving WAV still works.",
                )}</small>
              </span>
            </label>
            <label class="check-row" for="settings-stereo">
              <input type="checkbox" id="settings-stereo" />
              <span>
                <strong>${tr("스테레오 실험 (베타)", "Stereo experiment (beta)")}</strong>
                <small>${tr(
                  "결과 화면의 변신을 2채널로 만들어 합창·리버브를 좌우로 펼쳐요. 기본은 모노이며 대화 장면은 모노로 남아요.",
                  "Renders result-screen effects in stereo so chorus and reverb spread left and right. Default is mono; dialogue scenes stay mono.",
                )}</small>
              </span>
            </label>
            <label class="check-row" for="settings-prediction-mode">
              <input type="checkbox" id="settings-prediction-mode" />
              <span>
                <strong>${tr("예측 모드 (관찰 전에 맞혀 보기)", "Prediction mode (guess before observing)")}</strong>
                <small>${tr(
                  "프리셋을 적용하기 전에 높이와 길이가 어떻게 변할지 먼저 예측해요. 결과 화면과 탐구 노트에서 예측과 실제를 비교해요.",
                  "Before applying a preset, guess how pitch and length will change. Compare your guess with the result on screen and in mission notes.",
                )}</small>
              </span>
            </label>
            <label class="check-row" for="settings-easy-mode">
              <input type="checkbox" id="settings-easy-mode" />
              <span>
                <strong>${tr("쉬운 모드 (처음 쓰는 친구용)", "Easy mode (for first-time users)")}</strong>
                <small>${tr(
                  "프리셋 4종과 큰 버튼, 짧은 설명만 보여 줘요. 언제든 끌 수 있어요.",
                  "Shows only four presets, bigger buttons and shorter descriptions. Turn it off anytime.",
                )}</small>
              </span>
            </label>
            <label class="check-row" for="settings-save-projects">
              <input type="checkbox" id="settings-save-projects" />
              <span>
                <strong>${tr("이 기기에 프로젝트 저장 (선택)", "Save projects on this device (optional)")}</strong>
                <small>${tr(
                  "켜면 홈에 프로젝트 보관함이 나타나요. 원본 목소리와 효과 설정을 이 브라우저에만 저장하고, 언제든 모두 지울 수 있어요. 기본은 꺼짐이며 오디오는 서버로 보내지 않아요.",
                  "When on, a project locker appears on the home screen. It stores the original voice and effect settings in this browser only, and you can delete everything anytime. Off by default; audio is never uploaded.",
                )}</small>
              </span>
            </label>
            <label class="check-row" for="settings-reduced-motion">
              <input type="checkbox" id="settings-reduced-motion" />
              <span>
                <strong>${tr("모션 줄이기", "Reduce motion")}</strong>
                <small>${tr(
                  "레벨 막대·파형·화면 전환을 바로 표시해요. 기기에서 모션 줄이기를 켠 경우에도 자동으로 적용돼요.",
                  "Shows level bars, waveform changes and transitions instantly. Also follows your device's reduced-motion setting automatically.",
                )}</small>
              </span>
            </label>
          </div>
        </div>

        <section class="data-note" aria-labelledby="settings-data-title">
          <h3 id="settings-data-title">${icon("shield", 18)} ${tr("데이터와 개인정보", "Data & privacy")}</h3>
          <ul>
            <li>${tr(
              "녹음·불러온 파일·변신 결과는 이 기기 메모리에만 있어요. 새로고침하면 사라져요.",
              "Recordings, imported files and results stay only in this device's memory. Refresh clears them.",
            )}</li>
            <li>${tr(
              "서버로 보내지 않고, 계정도 없어요. 내려받기를 누른 WAV·PNG 파일만 기기에 남아요.",
              "Nothing is uploaded and there are no accounts. Only WAV/PNG files you download remain on the device.",
            )}</li>
            <li>${tr(
              "이 브라우저에는 설정·마지막 실험실 값·내가 저장한 실험실 프리셋(숫자)만 저장돼요.",
              "This browser stores only your settings, the last lab values and your named lab recipes (numbers only).",
            )}</li>
          </ul>
          <p class="data-note__links">
            <a href="#/help" data-close-dialog>${tr("소리 원리와 안전 안내 보기", "Sound principles & safety")} ${icon("arrow-right", 14)}</a>
          </p>
        </section>

        <div class="settings-actions">
          <button type="button" class="btn btn--ghost btn--small" id="settings-reset">${icon("reset", 16)} ${tr("저장된 설정 초기화", "Reset saved settings")}</button>
          <button type="button" class="btn btn--primary" data-close-dialog>${tr("확인", "Done")}</button>
        </div>
      </form>
    </div>
  `;
}

function buildSettingsDialog(): void {
  const dialog = document.getElementById("settings-dialog") as HTMLDialogElement | null;
  if (!dialog) return;
  dialog.innerHTML = settingsMarkup();
  dialog.dataset.lang = storeRef?.settings.language ?? "ko";

  const form = dialog.querySelector<HTMLFormElement>("#settings-form");
  if (!form) return;

  const maxInputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="max-record"]'));
  const themeInputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="theme"]'));
  const languageInputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="language"]'));
  const volume = form.querySelector<HTMLInputElement>("#settings-volume");
  const volumeOutput = form.querySelector<HTMLOutputElement>("#settings-volume-output");
  const reduced = form.querySelector<HTMLInputElement>("#settings-reduced-motion");
  const autoLevel = form.querySelector<HTMLInputElement>("#settings-auto-level");
  const visualOnly = form.querySelector<HTMLInputElement>("#settings-visual-only");
  const stereo = form.querySelector<HTMLInputElement>("#settings-stereo");
  const predictionMode = form.querySelector<HTMLInputElement>("#settings-prediction-mode");
  const easyMode = form.querySelector<HTMLInputElement>("#settings-easy-mode");
  const saveProjectsInput = form.querySelector<HTMLInputElement>("#settings-save-projects");
  const resetBtn = form.querySelector<HTMLButtonElement>("#settings-reset");

  const sync = (settings: Settings): void => {
    for (const input of maxInputs) input.checked = Number(input.value) === settings.maxRecordSec;
    for (const input of themeInputs) input.checked = input.value === settings.theme;
    for (const input of languageInputs) input.checked = input.value === settings.language;
    if (volume) volume.value = String(Math.round(settings.volume * 100));
    if (volumeOutput) volumeOutput.textContent = `${Math.round(settings.volume * 100)}%`;
    if (reduced) reduced.checked = settings.reducedMotion;
    if (autoLevel) autoLevel.checked = settings.autoLevel;
    if (visualOnly) visualOnly.checked = settings.visualOnly;
    if (stereo) stereo.checked = settings.stereo;
    if (predictionMode) predictionMode.checked = settings.predictionMode;
    if (easyMode) easyMode.checked = settings.easyMode;
    if (saveProjectsInput) saveProjectsInput.checked = settings.saveProjects;
  };

  const update = (patch: Partial<Settings>): void => {
    if (!storeRef) return;
    const previousLanguage = storeRef.settings.language;
    const next = storeRef.updateSettings(patch);
    sync(next);
    emitSettingsChanged(next);
    if (next.language !== previousLanguage) {
      // Rebuild the dialog copy in the new language while keeping it open.
      const wasOpen = dialog.open;
      buildSettingsDialog();
      if (wasOpen) showSettingsDialog();
    }
  };

  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("change", (event) => {
    const target = event.target as HTMLInputElement;
    if (target.name === "max-record") update({ maxRecordSec: Number(target.value) === 5 ? 5 : 10 });
    if (target.name === "theme") update({ theme: target.value as Theme });
    if (target.name === "language") update({ language: target.value as Language });
    if (target.id === "settings-reduced-motion") update({ reducedMotion: target.checked });
    if (target.id === "settings-auto-level") update({ autoLevel: target.checked });
    if (target.id === "settings-visual-only") update({ visualOnly: target.checked });
    if (target.id === "settings-stereo") update({ stereo: target.checked });
    if (target.id === "settings-prediction-mode") update({ predictionMode: target.checked });
    if (target.id === "settings-easy-mode") update({ easyMode: target.checked });
    if (target.id === "settings-save-projects") update({ saveProjects: target.checked });
  });
  volume?.addEventListener("input", () => {
    if (volumeOutput) volumeOutput.textContent = `${volume.value}%`;
    update({ volume: Number(volume.value) / 100 });
  });
  resetBtn?.addEventListener("click", () => {
    if (!storeRef) return;
    const previousLanguage = storeRef.settings.language;
    storeRef.resetStored();
    void import("../storage/projects").then((module) => module.clearProjects()).catch(() => undefined);
    sync(storeRef.settings);
    emitSettingsChanged(storeRef.settings);
    showToast(
      tr(
        "저장된 설정과 기억한 실험실 값을 지웠어요. 오디오는 원래 저장하지 않아요.",
        "Saved settings and remembered lab values were cleared. Audio was never stored.",
      ),
      "success",
    );
    if (storeRef.settings.language !== previousLanguage) {
      const wasOpen = dialog.open;
      buildSettingsDialog();
      if (wasOpen) showSettingsDialog();
    }
  });

  dialog.querySelectorAll<HTMLElement>("[data-close-dialog]").forEach((node) => {
    if (node.tagName === "A") {
      node.addEventListener("click", () => {
        if (dialog.open) dialog.close();
      });
    } else {
      node.addEventListener("click", () => dialog.close());
    }
  });
  closeOnBackdrop(dialog);
  (dialog as HTMLDialogElement & { __sync?: (s: Settings) => void }).__sync = sync;
}

function showSettingsDialog(): void {
  const dialog = document.getElementById("settings-dialog") as
    | (HTMLDialogElement & { __sync?: (s: Settings) => void })
    | null;
  if (!dialog) return;
  if (storeRef) dialog.__sync?.(storeRef.settings);
  if (!dialog.open) dialog.showModal();
  // Explicit initial focus on the heading gives screen readers context first.
  window.setTimeout(() => {
    if (dialog.open) dialog.querySelector<HTMLElement>(".dialog__title")?.focus();
  }, 0);
}

export function openSettingsDialog(): void {
  let dialog = document.getElementById("settings-dialog") as
    | (HTMLDialogElement & { __sync?: (s: Settings) => void })
    | null;
  if (!dialog || dialog.open) return;
  // Rebuild if the language changed since the dialog was last constructed.
  if (storeRef && dialog.dataset.lang !== storeRef.settings.language) {
    buildSettingsDialog();
    dialog = document.getElementById("settings-dialog") as typeof dialog;
    if (dialog) dialog.dataset.lang = storeRef?.settings.language ?? "ko";
  }
  showSettingsDialog();
}

/* ------------------------------------------------------------------ */
/* Updates dialog (content is lazy-loaded from docs/UPDATELOG.md)      */
/* ------------------------------------------------------------------ */

function buildUpdatesDialog(): void {
  const dialog = document.getElementById("updates-dialog") as HTMLDialogElement | null;
  if (!dialog) return;
  dialog.innerHTML = `
    <div class="dialog__panel updates-panel">
      <header class="dialog__head">
        <div>
          <p class="eyebrow">CHANGELOG</p>
          <h2 id="updates-title" class="dialog__title" tabindex="-1">${tr("업데이트 내역", "Update history")}</h2>
        </div>
        <button type="button" class="icon-btn" data-close-dialog aria-label="${tr("업데이트 내역 닫기", "Close update history")}">${icon("close", 20)}</button>
      </header>
      <p class="dialog__lead">${tr(
        "목소리 변신 연구소가 어떤 과정을 거쳐 만들어졌는지 날짜별로 모았어요.",
        "How Voice Lab has evolved, grouped by date.",
      )}</p>
      <div class="updates-list" id="updates-list"><p class="field-hint">${tr("내역을 불러오는 중…", "Loading history…")}</p></div>
    </div>
  `;

  dialog.querySelectorAll<HTMLElement>("[data-close-dialog]").forEach((node) => {
    node.addEventListener("click", () => dialog.close());
  });
  closeOnBackdrop(dialog);
  dialog.dataset.lang = storeRef?.settings.language ?? "ko";
  updatesPopulated = false;
}

export function openUpdatesDialog(): void {
  const dialog = document.getElementById("updates-dialog") as HTMLDialogElement | null;
  if (!dialog || dialog.open) return;
  if (dialog.dataset.lang !== (storeRef?.settings.language ?? "ko")) {
    buildUpdatesDialog();
  }
  dialog.showModal();
  window.setTimeout(() => {
    if (dialog.open) dialog.querySelector<HTMLElement>(".dialog__title")?.focus();
  }, 0);
  if (!updatesPopulated) {
    const list = dialog.querySelector<HTMLElement>("#updates-list");
    if (list) {
      void import("./updates")
        .then((module) => {
          module.renderUpdatesInto(list);
          updatesPopulated = true;
        })
        .catch(() => {
          list.textContent = tr("업데이트 내역을 불러오지 못했어요.", "Could not load the update history.");
        });
    }
  }
}

/* ------------------------------------------------------------------ */
/* Confirmation dialog                                                 */
/* ------------------------------------------------------------------ */

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  const dialog = document.getElementById("confirm-dialog") as HTMLDialogElement | null;
  if (!dialog) return Promise.resolve(window.confirm(`${options.title}\n\n${options.message}`));

  const tone = options.tone ?? "primary";
  const cancelLabel = options.cancelLabel ?? tr("취소", "Cancel");
  dialog.innerHTML = "";

  const panel = document.createElement("div");
  panel.className = "dialog__panel confirm-panel";

  const iconWrap = document.createElement("div");
  iconWrap.className = `confirm-icon confirm-icon--${tone}`;
  iconWrap.innerHTML = icon(tone === "danger" ? "trash" : "info", 24);

  const title = document.createElement("h2");
  title.className = "dialog__title";
  title.id = "confirm-title";
  title.textContent = options.title;
  dialog.setAttribute("aria-labelledby", "confirm-title");

  const message = document.createElement("p");
  message.className = "confirm-message";
  message.textContent = options.message;

  const actions = document.createElement("div");
  actions.className = "dialog__actions";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn--ghost";
  cancelBtn.textContent = cancelLabel;
  const confirmBtn = document.createElement("button");
  confirmBtn.type = "button";
  confirmBtn.className = tone === "danger" ? "btn btn--danger" : "btn btn--primary";
  confirmBtn.textContent = options.confirmLabel;
  actions.append(cancelBtn, confirmBtn);
  panel.append(iconWrap, title, message, actions);
  dialog.append(panel);

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (value: boolean): void => {
      if (settled) return;
      settled = true;
      cancelBtn.removeEventListener("click", onCancel);
      confirmBtn.removeEventListener("click", onConfirm);
      dialog.removeEventListener("cancel", onCancelEvent);
      dialog.removeEventListener("click", onBackdrop);
      if (dialog.open) dialog.close();
      resolve(value);
    };
    const onCancel = (): void => finish(false);
    const onConfirm = (): void => finish(true);
    const onCancelEvent = (event: Event): void => {
      event.preventDefault();
      finish(false);
    };
    const onBackdrop = (event: MouseEvent): void => {
      if (event.target === dialog) finish(false);
    };
    // Escape and backdrop clicks are handled above. Deliberately no "close"
    // listener: dialog.close() dispatches a queued close event, and if a new
    // confirmation opens before it fires, that stale event would cancel it.

    cancelBtn.addEventListener("click", onCancel);
    confirmBtn.addEventListener("click", onConfirm);
    dialog.addEventListener("cancel", onCancelEvent);
    dialog.addEventListener("click", onBackdrop);

    dialog.showModal();
    cancelBtn.focus();
  });
}

export function initDialogs(store: AppStore): void {
  storeRef = store;
  buildSettingsDialog();
  const dialog = document.getElementById("settings-dialog");
  if (dialog) (dialog as HTMLElement).dataset.lang = store.settings.language;
  buildUpdatesDialog();
}

/* ------------------------------------------------------------------ */
/* Long file segment picker                                            */
/* ------------------------------------------------------------------ */

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Ask which part of a 5–15 minute file to use. Returns the start time in
 * seconds, or null when cancelled. Only the chosen window is prepared.
 */
export function pickLongFileRange(durationSec: number, maxSec: number): Promise<number | null> {
  const total = Math.max(1, Number.isFinite(durationSec) ? durationSec : 1);
  const windowSec = Math.max(0.2, Math.min(total, Number.isFinite(maxSec) ? maxSec : 10));
  const maxStart = Math.max(0, Math.floor((total - windowSec) * 10) / 10);

  const dialog = document.createElement("dialog");
  dialog.id = "long-file-dialog";
  dialog.className = "dialog long-file-dialog";
  dialog.setAttribute("aria-labelledby", "long-file-title");
  const panel = document.createElement("div");
  panel.className = "dialog__panel confirm-panel";
  const iconWrap = document.createElement("div");
  iconWrap.className = "confirm-icon confirm-icon--primary";
  iconWrap.innerHTML = icon("clock", 24);
  const title = document.createElement("h2");
  title.className = "dialog__title";
  title.id = "long-file-title";
  title.textContent = tr("긴 파일이에요. 사용할 구간을 골라요", "Long file: choose the part to use");
  const message = document.createElement("p");
  message.className = "confirm-message";
  const rangeLabel = document.createElement("label");
  rangeLabel.className = "long-file-range";
  rangeLabel.setAttribute("for", "long-file-start");
  const rangeLabelText = document.createElement("span");
  rangeLabelText.textContent = tr("시작 위치", "Start position");
  const rangeOutput = document.createElement("output");
  rangeOutput.className = "long-file-output";
  rangeOutput.id = "long-file-output";
  rangeOutput.setAttribute("for", "long-file-start");
  const range = document.createElement("input");
  range.type = "range";
  range.id = "long-file-start";
  range.className = "range-input";
  range.min = "0";
  range.max = String(Math.max(0.1, maxStart));
  range.step = "0.5";
  range.value = "0";
  const hint = document.createElement("p");
  hint.className = "field-hint";
  hint.textContent = tr(
    "5분이 넘는 파일은 16kHz로 가볍게 읽은 뒤 선택한 구간만 최대 길이에 맞춰 사용해요. 소리는 이 기기 안에서만 처리돼요.",
    "Files over 5 minutes are decoded lightly at 16kHz, then only the chosen window (up to the recording limit) is used. Everything stays on this device.",
  );
  const actions = document.createElement("div");
  actions.className = "dialog__actions";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn--ghost";
  cancelBtn.textContent = tr("취소", "Cancel");
  const confirmBtn = document.createElement("button");
  confirmBtn.type = "button";
  confirmBtn.className = "btn btn--primary";
  confirmBtn.id = "long-file-confirm";
  confirmBtn.textContent = tr("이 구간 불러오기", "Load this part");

  const formatTime = (sec: number): string => {
    const safe = Math.max(0, Math.floor(sec));
    return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
  };
  message.textContent = tr(
    `전체 길이 ${formatTime(total)} · 이 기기에서는 최대 ${windowSec.toFixed(0)}초 구간을 사용해요.`,
    `Total length ${formatTime(total)} · up to ${windowSec.toFixed(0)} seconds of this window will be used.`,
  );
  const sync = (): void => {
    const start = clampNumber(Number(range.value), 0, maxStart);
    rangeOutput.textContent = `${formatTime(start)} – ${formatTime(start + windowSec)}`;
  };
  range.addEventListener("input", sync);
  sync();
  rangeLabel.append(rangeLabelText, rangeOutput);
  actions.append(cancelBtn, confirmBtn);
  panel.append(iconWrap, title, message, rangeLabel, range, hint, actions);
  dialog.append(panel);
  document.body.append(dialog);

  return new Promise<number | null>((resolve) => {
    let settled = false;
    const finish = (value: number | null): void => {
      if (settled) return;
      settled = true;
      cancelBtn.removeEventListener("click", onCancel);
      confirmBtn.removeEventListener("click", onConfirm);
      dialog.removeEventListener("cancel", onCancelEvent);
      dialog.removeEventListener("click", onBackdrop);
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(value);
    };
    const onCancel = (): void => finish(null);
    const onConfirm = (): void => finish(clampNumber(Number(range.value), 0, maxStart));
    const onCancelEvent = (event: Event): void => {
      event.preventDefault();
      finish(null);
    };
    const onBackdrop = (event: MouseEvent): void => {
      if (event.target === dialog) finish(null);
    };
    cancelBtn.addEventListener("click", onCancel);
    confirmBtn.addEventListener("click", onConfirm);
    dialog.addEventListener("cancel", onCancelEvent);
    dialog.addEventListener("click", onBackdrop);
    dialog.showModal();
    range.focus();
  });
}
