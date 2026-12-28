import {
  CLASSROOM_ROLES,
  CLASSROOM_TOTAL_SEC,
  CLASSROOM_VARIABLES,
  stepForElapsed,
  stepQuestion,
  stepSummary,
  stepTitle,
  stepsForMode,
  type ClassroomMode,
  type ClassroomStep,
} from "../domain/classroom";
import { getLanguage, tr } from "../i18n";
import { qs, qsa } from "./dom";
import { icon } from "./icons";
import type { View } from "./view";

export const CLASSROOM_STORAGE_KEY = "voice-lab:classroom";

type SavedClassroomState = {
  mode?: ClassroomMode;
  elapsedSec?: number;
  running?: boolean;
  savedAt?: number;
};

type WakeLockLike = { release: () => Promise<void> };

function formatClockPadded(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function loadSavedState(): { mode: ClassroomMode; elapsedSec: number; running: boolean } {
  try {
    if (typeof sessionStorage === "undefined") return { mode: "standard", elapsedSec: 0, running: false };
    const raw = sessionStorage.getItem(CLASSROOM_STORAGE_KEY);
    if (!raw) return { mode: "standard", elapsedSec: 0, running: false };
    const parsed = JSON.parse(raw) as SavedClassroomState;
    const mode: ClassroomMode = parsed.mode === "rotation" ? "rotation" : "standard";
    const base = Number.isFinite(parsed.elapsedSec) ? Math.max(0, Math.min(CLASSROOM_TOTAL_SEC, parsed.elapsedSec as number)) : 0;
    const running = Boolean(parsed.running) && base < CLASSROOM_TOTAL_SEC;
    const savedAt = Number.isFinite(parsed.savedAt) ? (parsed.savedAt as number) : Date.now();
    const elapsedSec = running ? Math.min(CLASSROOM_TOTAL_SEC, base + Math.max(0, Date.now() - savedAt) / 1000) : base;
    return { mode, elapsedSec, running: running && elapsedSec < CLASSROOM_TOTAL_SEC };
  } catch {
    return { mode: "standard", elapsedSec: 0, running: false };
  }
}

export function renderClassroomView(): View {
  const el = document.createElement("div");
  el.className = "view classroom-view";
  const language = getLanguage();
  const totalStepsFor = (mode: ClassroomMode): number => stepsForMode(mode).length;
  document.body.dataset.classroom = "true";

  const initial = loadSavedState();
  let mode: ClassroomMode = initial.mode;
  let steps: ClassroomStep[] = stepsForMode(mode);
  let totalSteps = totalStepsFor(mode);

  el.innerHTML = `
    <header class="classroom-top">
      <a class="crumb" href="#/class">${icon("arrow-left", 16)} ${tr("수업 카드로", "Lesson card")}</a>
      <span class="classroom-top__label">${icon("clock", 16)} ${tr("수업 모드 · 40분", "Classroom mode · 40 min")}</span>
      <div class="classroom-top__actions">
        <button type="button" class="btn btn--ghost btn--small" id="classroom-present" aria-pressed="false">${icon("wave", 16)} <span id="classroom-present-label">${tr("발표 모드", "Present mode")}</span></button>
        <button type="button" class="btn btn--ghost btn--small" id="classroom-fs">${icon("sparkle", 16)} ${tr("전체 화면", "Full screen")}</button>
      </div>
    </header>

    <div class="classroom-mode-bar">
      <div class="classroom-mode-toggle" role="group" aria-label="${tr("수업 흐름 선택", "Lesson flow")}">
        <button type="button" class="classroom-mode-btn" data-classroom-mode="standard" aria-pressed="false">${tr("40분 표준", "40-min standard")}</button>
        <button type="button" class="classroom-mode-btn" data-classroom-mode="rotation" aria-pressed="false">${tr("모둠 순환 (8분 × 4)", "Group rotation (8 min × 4)")}</button>
      </div>
      <p class="classroom-mode-note" id="classroom-mode-note"></p>
    </div>

    <section class="classroom-stage" aria-label="${tr("수업 진행", "Class progress")}">
      <div class="classroom-timer-panel">
        <p class="classroom-step-time" id="classroom-step-time"></p>
        <p class="classroom-clock" id="classroom-clock" aria-live="off">00:00</p>
        <div class="classroom-clock-meta">
          <span id="classroom-remaining"></span>
          <span id="classroom-status" role="status" aria-live="polite"></span>
        </div>
        <progress id="classroom-progress" max="${CLASSROOM_TOTAL_SEC}" value="0" aria-label="${tr("40분 수업 진행률", "40-minute lesson progress")}"></progress>
        <div class="classroom-controls">
          <button type="button" class="btn btn--primary btn--hero" id="classroom-toggle">${icon("play", 22)}<span id="classroom-toggle-label">${tr("수업 시작", "Start lesson")}</span></button>
          <button type="button" class="btn btn--secondary" id="classroom-reset">${icon("reset", 18)} ${tr("처음으로", "Reset")}</button>
        </div>
      </div>

      <article class="classroom-step-card" id="classroom-step-card">
        <p class="eyebrow" id="classroom-step-kicker"></p>
        <h1 id="classroom-step-title"></h1>
        <p class="classroom-step-summary" id="classroom-step-summary"></p>
        <div class="classroom-question">
          <span class="classroom-question__label">${icon("lightbulb", 18)} ${tr("관찰 질문", "Focus question")}</span>
          <strong id="classroom-step-question"></strong>
        </div>
        <div class="classroom-variables" aria-label="${tr("모둠별 변인 카드", "Group variable cards")}">
          <span class="classroom-variables__label" id="classroom-variables-label">${tr("모둠 변인", "Group variables")}</span>
          <div class="classroom-variables__chips" id="classroom-variables-chips"></div>
        </div>
        <div class="classroom-roles" id="classroom-roles" hidden>
          <span class="classroom-variables__label">${tr("모둠 역할", "Group roles")}</span>
          <div class="classroom-roles__chips">
            ${CLASSROOM_ROLES.map(
              (role) =>
                `<span class="classroom-role" title="${language === "en" ? role.dutyEn : role.dutyKo}"><b>${String(CLASSROOM_ROLES.indexOf(role) + 1).padStart(2, "0")}</b> ${language === "en" ? role.en : role.ko}</span>`,
            ).join("")}
          </div>
        </div>
      </article>
    </section>

    <nav class="classroom-steps" aria-label="${tr("수업 단계", "Lesson steps")}">
      <ol class="classroom-step-list" id="classroom-step-list"></ol>
    </nav>

    <p class="visually-hidden" id="classroom-live" role="status" aria-live="polite" aria-atomic="true"></p>
  `;

  const clockEl = qs<HTMLElement>(el, "#classroom-clock");
  const stepTimeEl = qs<HTMLElement>(el, "#classroom-step-time");
  const remainingEl = qs<HTMLElement>(el, "#classroom-remaining");
  const statusEl = qs<HTMLElement>(el, "#classroom-status");
  const progressEl = qs<HTMLProgressElement>(el, "#classroom-progress");
  const toggleBtn = qs<HTMLButtonElement>(el, "#classroom-toggle");
  const resetBtn = qs<HTMLButtonElement>(el, "#classroom-reset");
  const fullscreenBtn = qs<HTMLButtonElement>(el, "#classroom-fs");
  const presentBtn = qs<HTMLButtonElement>(el, "#classroom-present");
  const presentLabel = qs<HTMLElement>(el, "#classroom-present-label");
  const stepKicker = qs<HTMLElement>(el, "#classroom-step-kicker");
  const stepTitleEl = qs<HTMLElement>(el, "#classroom-step-title");
  const stepSummaryEl = qs<HTMLElement>(el, "#classroom-step-summary");
  const stepQuestionEl = qs<HTMLElement>(el, "#classroom-step-question");
  const stepListEl = qs<HTMLOListElement>(el, "#classroom-step-list");
  const variablesChips = qs<HTMLElement>(el, "#classroom-variables-chips");
  const variablesLabel = qs<HTMLElement>(el, "#classroom-variables-label");
  const rolesBox = qs<HTMLElement>(el, "#classroom-roles");
  const modeNote = qs<HTMLElement>(el, "#classroom-mode-note");
  const modeButtons = qsa<HTMLButtonElement>(el, "[data-classroom-mode]");
  const live = qs<HTMLElement>(el, "#classroom-live");

  let running = initial.running;
  let elapsedSec = initial.elapsedSec;
  let lastTick = Date.now();
  let currentStepIndex = -1;
  let finishedAnnounced = false;
  let destroyed = false;
  let enteredFullscreen = false;
  let presenting = false;
  let lastPersistedSec = -1;
  let wakeLock: WakeLockLike | null = null;
  let stepButtons: HTMLButtonElement[] = [];

  const announce = (message: string): void => {
    live.textContent = "";
    window.setTimeout(() => {
      if (!destroyed) live.textContent = message;
    }, 30);
  };

  const persist = (): void => {
    try {
      if (typeof sessionStorage === "undefined") return;
      sessionStorage.setItem(
        CLASSROOM_STORAGE_KEY,
        JSON.stringify({ mode, elapsedSec, running, savedAt: Date.now() } satisfies SavedClassroomState),
      );
      lastPersistedSec = Math.floor(elapsedSec);
    } catch {
      // Session storage can be blocked; the timer still works in memory.
    }
  };

  const requestWake = async (): Promise<void> => {
    if (!running || wakeLock) return;
    try {
      const wake = (navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<WakeLockLike> };
      }).wakeLock;
      if (!wake) return;
      wakeLock = await wake.request("screen");
    } catch {
      wakeLock = null;
    }
  };

  const releaseWake = async (): Promise<void> => {
    const current = wakeLock;
    wakeLock = null;
    if (current) {
      try {
        await current.release();
      } catch {
        // ignore
      }
    }
  };

  const renderStepList = (): void => {
    stepListEl.innerHTML = steps
      .map(
        (step, index) => `
        <li>
          <button type="button" class="classroom-step-btn" data-step-index="${index}">
            <span class="classroom-step-btn__time">${String(step.startMin).padStart(2, "0")}–${String(step.endMin).padStart(2, "0")}${tr("분", "m")}</span>
            <span class="classroom-step-btn__title">${stepTitle(step, language)}</span>
          </button>
        </li>`,
      )
      .join("");
    stepButtons = qsa<HTMLButtonElement>(stepListEl, ".classroom-step-btn");
    stepButtons.forEach((button, index) => {
      button.addEventListener("click", () => {
        const step = steps[index];
        elapsedSec = step.startMin * 60;
        lastTick = Date.now();
        finishedAnnounced = false;
        updateClockUi();
        persist();
        announce(
          language === "en"
            ? `Jumped to step ${index + 1}: ${stepTitle(step, "en")}`
            : `${index + 1}단계로 이동했어요: ${stepTitle(step, "ko")}`,
        );
      });
    });
  };

  const renderVariables = (): void => {
    if (mode === "rotation") {
      variablesChips.innerHTML = steps
        .filter((step) => step.id.startsWith("station-"))
        .map((step, index) => `<span class="classroom-var">${String(index + 1).padStart(2, "0")} · ${language === "en" ? step.titleEn.replace(/^Station \d+ · /, "") : step.title.replace(/^스테이션 \d+ · /, "")}</span>`)
        .join("");
      variablesLabel.textContent = tr("스테이션", "Stations");
      rolesBox.hidden = false;
      modeNote.textContent = tr(
        "4개 스테이션을 8분씩 돌며 역할을 바꿔요. 활동지는 수업 카드에서 인쇄할 수 있어요.",
        "Rotate through four stations for 8 minutes each and swap roles. Print the worksheet from the lesson card.",
      );
    } else {
      variablesChips.innerHTML = CLASSROOM_VARIABLES.map(
        (item, index) => `<span class="classroom-var">${String(index + 1).padStart(2, "0")} · ${language === "en" ? item.en : item.ko}</span>`,
      ).join("");
      variablesLabel.textContent = tr("모둠 변인", "Group variables");
      rolesBox.hidden = true;
      modeNote.textContent = tr(
        "40분 표준 흐름이에요. 타이머는 화면을 옮겨도 이어져요.",
        "Standard 40-minute flow. The timer keeps running when you change screens.",
      );
    }
    modeButtons.forEach((button) => {
      const active = button.dataset.classroomMode === mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  };

  const setToggleButton = (): void => {
    if (running) {
      toggleBtn.innerHTML = `${icon("pause", 22)}<span id="classroom-toggle-label">${tr("일시정지", "Pause")}</span>`;
    } else if (elapsedSec >= CLASSROOM_TOTAL_SEC) {
      toggleBtn.innerHTML = `${icon("play", 22)}<span id="classroom-toggle-label">${tr("처음부터 다시", "Start over")}</span>`;
    } else if (elapsedSec > 0) {
      toggleBtn.innerHTML = `${icon("play", 22)}<span id="classroom-toggle-label">${tr("계속하기", "Resume")}</span>`;
    } else {
      toggleBtn.innerHTML = `${icon("play", 22)}<span id="classroom-toggle-label">${tr("수업 시작", "Start lesson")}</span>`;
    }
  };

  const renderStep = (index: number, force = false): void => {
    if (!force && index === currentStepIndex) return;
    const changed = index !== currentStepIndex;
    currentStepIndex = index;
    const step = steps[index];
    stepKicker.textContent = `STEP ${String(index + 1).padStart(2, "0")} / ${String(totalSteps).padStart(2, "0")}`;
    stepTitleEl.textContent = stepTitle(step, language);
    stepSummaryEl.textContent = stepSummary(step, language);
    stepQuestionEl.textContent = stepQuestion(step, language);
    stepButtons.forEach((button, buttonIndex) => {
      const active = buttonIndex === index;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    if (changed) {
      announce(
        language === "en"
          ? `Step ${index + 1}: ${stepTitle(step, "en")}`
          : `${index + 1}단계: ${stepTitle(step, "ko")}`,
      );
    }
  };

  const updateClockUi = (): void => {
    const clamped = Math.min(CLASSROOM_TOTAL_SEC, Math.max(0, elapsedSec));
    const { step, index } = stepForElapsed(clamped, steps);
    clockEl.textContent = formatClockPadded(clamped);
    stepTimeEl.textContent =
      language === "en"
        ? `STEP ${index + 1}/${totalSteps} · ${step.startMin}–${step.endMin} min`
        : `STEP ${index + 1}/${totalSteps} · ${step.startMin}–${step.endMin}분`;
    const remaining = Math.max(0, CLASSROOM_TOTAL_SEC - clamped);
    remainingEl.textContent =
      language === "en" ? `Remaining ${formatClockPadded(remaining)}` : `남은 시간 ${formatClockPadded(remaining)}`;
    progressEl.value = clamped;
    if (clamped >= CLASSROOM_TOTAL_SEC) {
      statusEl.textContent = language === "en" ? "Time is up!" : "수업 시간이 끝났어요!";
    } else if (running) {
      statusEl.textContent = language === "en" ? "In progress" : "진행 중";
    } else if (clamped > 0) {
      statusEl.textContent = language === "en" ? "Paused" : "일시정지됨";
    } else {
      statusEl.textContent = language === "en" ? "Ready" : "시작 전";
    }
    renderStep(index);
  };

  const tick = (): void => {
    if (destroyed) return;
    const now = Date.now();
    if (running) {
      elapsedSec = Math.min(CLASSROOM_TOTAL_SEC, elapsedSec + Math.max(0, now - lastTick) / 1000);
      if (elapsedSec >= CLASSROOM_TOTAL_SEC) {
        running = false;
        setToggleButton();
        void releaseWake();
        if (!finishedAnnounced) {
          finishedAnnounced = true;
          announce(language === "en" ? "Time is up! Wrap up the lesson." : "40분 수업 시간이 끝났어요! 저장과 정리로 마무리해요.");
        }
        persist();
      } else if (Math.floor(elapsedSec) !== lastPersistedSec) {
        persist();
      }
    }
    lastTick = now;
    updateClockUi();
  };

  const startOrResume = (): void => {
    if (running) return;
    if (elapsedSec >= CLASSROOM_TOTAL_SEC) {
      elapsedSec = 0;
      finishedAnnounced = false;
    }
    running = true;
    lastTick = Date.now();
    setToggleButton();
    updateClockUi();
    persist();
    void requestWake();
    announce(language === "en" ? "Lesson timer started." : "수업 타이머를 시작했어요.");
  };

  const pause = (): void => {
    if (!running) return;
    running = false;
    setToggleButton();
    updateClockUi();
    persist();
    void releaseWake();
    announce(language === "en" ? "Lesson timer paused." : "수업 타이머를 잠시 멈췄어요.");
  };

  toggleBtn.addEventListener("click", () => {
    if (running) pause();
    else startOrResume();
  });
  resetBtn.addEventListener("click", () => {
    running = false;
    elapsedSec = 0;
    lastTick = Date.now();
    finishedAnnounced = false;
    currentStepIndex = -1;
    setToggleButton();
    updateClockUi();
    persist();
    void releaseWake();
    announce(language === "en" ? "Lesson timer reset." : "수업 타이머를 처음으로 되돌렸어요.");
  });

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const next = button.dataset.classroomMode === "rotation" ? "rotation" : "standard";
      if (next === mode) return;
      mode = next;
      steps = stepsForMode(mode);
      totalSteps = totalStepsFor(mode);
      currentStepIndex = -1;
      renderStepList();
      renderVariables();
      updateClockUi();
      persist();
      announce(
        mode === "rotation"
          ? language === "en"
            ? "Group rotation mode: four 8-minute stations."
            : "모둠 순환 모드로 바꿨어요. 8분씩 네 스테이션을 돌아요."
          : language === "en"
            ? "Standard 40-minute flow."
            : "40분 표준 흐름으로 바꿨어요.",
      );
    });
  });

  // --- Presentation mode (CSS fallback that works without Fullscreen API) ---
  const setPresenting = (value: boolean): void => {
    presenting = value;
    el.classList.toggle("is-presenting", value);
    if (value) document.body.dataset.classroomPresent = "true";
    else delete document.body.dataset.classroomPresent;
    presentBtn.setAttribute("aria-pressed", value ? "true" : "false");
    presentLabel.textContent = value ? tr("발표 모드 종료", "Exit present mode") : tr("발표 모드", "Present mode");
  };
  presentBtn.addEventListener("click", () => {
    setPresenting(!presenting);
    announce(presenting ? tr("발표 모드를 켰어요.", "Present mode on.") : tr("발표 모드를 껐어요.", "Present mode off."));
  });

  const onFullscreenChange = (): void => {
    const isFullscreen = Boolean(document.fullscreenElement);
    if (!isFullscreen) enteredFullscreen = false;
    fullscreenBtn.innerHTML = `${icon("sparkle", 16)} ${isFullscreen ? tr("전체 화면 끄기", "Exit full screen") : tr("전체 화면", "Full screen")}`;
  };

  if (typeof document.documentElement.requestFullscreen !== "function") {
    fullscreenBtn.hidden = true;
  } else {
    fullscreenBtn.addEventListener("click", () => {
      void (async () => {
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen();
          } else {
            await document.documentElement.requestFullscreen();
            enteredFullscreen = true;
          }
        } catch {
          // Fullscreen may be blocked by the browser or an iframe policy; present mode still works.
        }
      })();
    });
    document.addEventListener("fullscreenchange", onFullscreenChange);
  }

  const onVisibility = (): void => {
    if (!document.hidden && running) {
      lastTick = Date.now();
      void requestWake();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  const onPageHide = (): void => persist();
  window.addEventListener("pagehide", onPageHide);

  const interval = window.setInterval(tick, 250);
  renderStepList();
  renderVariables();
  setToggleButton();
  updateClockUi();
  if (running) {
    lastTick = Date.now();
    void requestWake();
  }

  return {
    el,
    destroy() {
      persist();
      destroyed = true;
      window.clearInterval(interval);
      void releaseWake();
      delete document.body.dataset.classroom;
      delete document.body.dataset.classroomPresent;
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      if (enteredFullscreen && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    },
  };
}
