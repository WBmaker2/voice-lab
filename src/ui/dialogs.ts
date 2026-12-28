import updateLogRaw from "../../docs/UPDATELOG.md?raw";
import { SETTINGS_CHANGED_EVENT } from "../app/events";
import type { AppStore } from "../app/store";
import { parseChangelog } from "../domain/changelog";
import type { Settings, Theme } from "../domain/types";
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

function buildSettingsDialog(): void {
  const dialog = document.getElementById("settings-dialog") as HTMLDialogElement | null;
  if (!dialog) return;
  dialog.innerHTML = `
    <div class="dialog__panel settings-panel">
      <header class="dialog__head">
        <div>
          <p class="eyebrow">SETTINGS</p>
          <h2 id="settings-title" class="dialog__title">설정</h2>
        </div>
        <button type="button" class="icon-btn" data-close-dialog aria-label="설정 닫기">${icon("close", 20)}</button>
      </header>

      <form id="settings-form" class="settings-form" novalidate>
        <fieldset class="field-group">
          <legend>최대 녹음 길이</legend>
          <div class="segmented" role="presentation">
            <label class="segment">
              <input type="radio" name="max-record" value="5" id="settings-max-5" />
              <span>5초</span>
            </label>
            <label class="segment">
              <input type="radio" name="max-record" value="10" id="settings-max-10" />
              <span>10초</span>
            </label>
          </div>
          <p class="field-hint" id="settings-max-hint">다음 녹음과 파일 불러오기부터 적용돼요. 길게 녹음해도 이 길이에서 잘려요.</p>
        </fieldset>

        <div class="field-group">
          <div class="field-row">
            <label for="settings-volume">재생 볼륨</label>
            <output for="settings-volume" id="settings-volume-output" class="field-value">70%</output>
          </div>
          <input type="range" id="settings-volume" class="range-input" min="0" max="100" step="5" value="70" />
          <p class="field-hint">듣기 버튼으로 재생할 때의 소리 크기예요. 효과 처리에는 영향을 주지 않아요.</p>
        </div>

        <fieldset class="field-group">
          <legend>테마</legend>
          <div class="segmented segmented--wide" role="presentation">
            <label class="segment">
              <input type="radio" name="theme" value="dark" id="settings-theme-dark" />
              <span>${icon("sparkle", 16)} 어둡게</span>
            </label>
            <label class="segment">
              <input type="radio" name="theme" value="light" id="settings-theme-light" />
              <span>${icon("lightbulb", 16)} 밝게</span>
            </label>
          </div>
        </fieldset>

        <div class="field-group field-group--check">
          <label class="check-row" for="settings-reduced-motion">
            <input type="checkbox" id="settings-reduced-motion" />
            <span>
              <strong>모션 줄이기</strong>
              <small>레벨 막대와 파형이 천천히 움직이지 않고 바로 표시돼요.</small>
            </span>
          </label>
        </div>

        <section class="data-note" aria-labelledby="settings-data-title">
          <h3 id="settings-data-title">${icon("shield", 18)} 데이터와 개인정보</h3>
          <ul>
            <li>녹음·불러온 파일·변신 결과는 <strong>이 기기 메모리</strong>에만 있어요. 새로고침하면 사라져요.</li>
            <li>서버로 보내지 않고, 계정도 없어요. 내려받기를 누른 WAV·PNG 파일만 기기에 남아요.</li>
            <li>이 브라우저에는 <strong>설정과 마지막 실험실 값</strong>만 저장돼요.</li>
          </ul>
          <p class="data-note__links">
            <a href="#/help" data-close-dialog>소리 원리와 안전 안내 보기 ${icon("arrow-right", 14)}</a>
          </p>
        </section>

        <div class="settings-actions">
          <button type="button" class="btn btn--ghost btn--small" id="settings-reset">${icon("reset", 16)} 저장된 설정 초기화</button>
          <button type="button" class="btn btn--primary" data-close-dialog>확인</button>
        </div>
      </form>
    </div>
  `;

  const form = dialog.querySelector<HTMLFormElement>("#settings-form");
  if (!form) return;

  const maxInputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="max-record"]'));
  const themeInputs = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="theme"]'));
  const volume = form.querySelector<HTMLInputElement>("#settings-volume");
  const volumeOutput = form.querySelector<HTMLOutputElement>("#settings-volume-output");
  const reduced = form.querySelector<HTMLInputElement>("#settings-reduced-motion");
  const resetBtn = form.querySelector<HTMLButtonElement>("#settings-reset");

  const sync = (settings: Settings): void => {
    for (const input of maxInputs) input.checked = Number(input.value) === settings.maxRecordSec;
    for (const input of themeInputs) input.checked = input.value === settings.theme;
    if (volume) volume.value = String(Math.round(settings.volume * 100));
    if (volumeOutput) volumeOutput.textContent = `${Math.round(settings.volume * 100)}%`;
    if (reduced) reduced.checked = settings.reducedMotion;
  };

  const update = (patch: Partial<Settings>): void => {
    if (!storeRef) return;
    const next = storeRef.updateSettings(patch);
    sync(next);
    emitSettingsChanged(next);
  };

  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("change", (event) => {
    const target = event.target as HTMLInputElement;
    if (target.name === "max-record") update({ maxRecordSec: Number(target.value) === 5 ? 5 : 10 });
    if (target.name === "theme") update({ theme: target.value as Theme });
    if (target.id === "settings-reduced-motion") update({ reducedMotion: target.checked });
  });
  volume?.addEventListener("input", () => {
    if (volumeOutput) volumeOutput.textContent = `${volume.value}%`;
    update({ volume: Number(volume.value) / 100 });
  });
  resetBtn?.addEventListener("click", () => {
    if (!storeRef) return;
    storeRef.resetStored();
    sync(storeRef.settings);
    emitSettingsChanged(storeRef.settings);
    showToast("저장된 설정과 기억한 실험실 값을 지웠어요. 오디오는 원래 저장하지 않아요.", "success");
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

export function openSettingsDialog(): void {
  const dialog = document.getElementById("settings-dialog") as
    | (HTMLDialogElement & { __sync?: (s: Settings) => void })
    | null;
  if (!dialog || dialog.open) return;
  if (storeRef) dialog.__sync?.(storeRef.settings);
  dialog.showModal();
}

/* ------------------------------------------------------------------ */
/* Updates dialog                                                      */
/* ------------------------------------------------------------------ */

function buildUpdatesDialog(): void {
  const dialog = document.getElementById("updates-dialog") as HTMLDialogElement | null;
  if (!dialog) return;
  dialog.innerHTML = `
    <div class="dialog__panel updates-panel">
      <header class="dialog__head">
        <div>
          <p class="eyebrow">CHANGELOG</p>
          <h2 id="updates-title" class="dialog__title">업데이트 내역</h2>
        </div>
        <button type="button" class="icon-btn" data-close-dialog aria-label="업데이트 내역 닫기">${icon("close", 20)}</button>
      </header>
      <p class="dialog__lead">목소리 변신 연구소가 어떤 과정을 거쳐 만들어졌는지 날짜별로 모았어요.</p>
      <div class="updates-list" id="updates-list"></div>
    </div>
  `;

  const list = dialog.querySelector<HTMLElement>("#updates-list");
  const entries = parseChangelog(updateLogRaw);
  if (list) {
    if (entries.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = "아직 기록된 업데이트가 없어요.";
      list.append(empty);
    }
    for (const entry of entries) {
      const section = document.createElement("section");
      section.className = "update-entry";
      const heading = document.createElement("h3");
      heading.className = "update-entry__date";
      heading.textContent = entry.date;
      const listEl = document.createElement("ul");
      listEl.className = "update-entry__items";

      let lastTopItem: HTMLLIElement | null = null;
      let nestedList: HTMLUListElement | null = null;
      for (const item of entry.items) {
        const li = document.createElement("li");
        li.textContent = item.text;
        if (item.depth === 0) {
          listEl.append(li);
          lastTopItem = li;
          nestedList = null;
        } else {
          if (!nestedList) {
            nestedList = document.createElement("ul");
            nestedList.className = "update-entry__nested";
            if (lastTopItem) lastTopItem.append(nestedList);
            else listEl.append(nestedList);
          }
          nestedList.append(li);
        }
      }
      section.append(heading, listEl);
      list.append(section);
    }
  }

  dialog.querySelectorAll<HTMLElement>("[data-close-dialog]").forEach((node) => {
    node.addEventListener("click", () => dialog.close());
  });
  closeOnBackdrop(dialog);
}

export function openUpdatesDialog(): void {
  const dialog = document.getElementById("updates-dialog") as HTMLDialogElement | null;
  if (!dialog || dialog.open) return;
  dialog.showModal();
}

/* ------------------------------------------------------------------ */
/* Confirmation dialog                                                 */
/* ------------------------------------------------------------------ */

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  const dialog = document.getElementById("confirm-dialog") as HTMLDialogElement | null;
  if (!dialog) return Promise.resolve(window.confirm(`${options.title}\n\n${options.message}`));

  const tone = options.tone ?? "primary";
  const cancelLabel = options.cancelLabel ?? "취소";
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
      dialog.removeEventListener("close", onClose);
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
    const onClose = (): void => finish(false);

    cancelBtn.addEventListener("click", onCancel);
    confirmBtn.addEventListener("click", onConfirm);
    dialog.addEventListener("cancel", onCancelEvent);
    dialog.addEventListener("click", onBackdrop);
    dialog.addEventListener("close", onClose);

    dialog.showModal();
    cancelBtn.focus();
  });
}

export function initDialogs(store: AppStore): void {
  storeRef = store;
  buildSettingsDialog();
  buildUpdatesDialog();
}
