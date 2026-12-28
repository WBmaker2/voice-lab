import {
  CLASSROOM_STEPS,
  CLASSROOM_TOTAL_SEC,
  CLASSROOM_VARIABLES,
  stepForElapsed,
  stepQuestion,
  stepSummary,
  stepTitle,
} from "../domain/classroom";
import { getLanguage, tr } from "../i18n";
import { qs, qsa } from "./dom";
import { icon } from "./icons";
import type { View } from "./view";

function formatClockPadded(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function renderClassroomView(): View {
  const el = document.createElement("div");
  el.className = "view classroom-view";
  const language = getLanguage();
  const totalSteps = CLASSROOM_STEPS.length;
  document.body.dataset.classroom = "true";

  el.innerHTML = `
    <header class="classroom-top">
      <a class="crumb" href="#/class">${icon("arrow-left", 16)} ${tr("수업 카드로", "Lesson card")}</a>
      <span class="classroom-top__label">${icon("clock", 16)} ${tr("수업 모드 · 40분", "Classroom mode · 40 min")}</span>
      <button type="button" class="btn btn--ghost btn--small" id="classroom-fs">${icon("sparkle", 16)} ${tr("전체 화면", "Full screen")}</button>
    </header>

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
          <span class="classroom-variables__label">${tr("모둠 변인", "Group variables")}</span>
          <div class="classroom-variables__chips">
            ${CLASSROOM_VARIABLES.map((item, index) => `<span class="classroom-var">${String(index + 1).padStart(2, "0")} · ${language === "en" ? item.en : item.ko}</span>`).join("")}
          </div>
        </div>
      </article>
    </section>

    <nav class="classroom-steps" aria-label="${tr("수업 단계", "Lesson steps")}">
      <ol class="classroom-step-list" id="classroom-step-list">
        ${CLASSROOM_STEPS.map(
          (step, index) => `
          <li>
            <button type="button" class="classroom-step-btn" data-step-index="${index}">
              <span class="classroom-step-btn__time">${String(step.startMin).padStart(2, "0")}–${String(step.endMin).padStart(2, "0")}${tr("분", "m")}</span>
              <span class="classroom-step-btn__title">${stepTitle(step, language)}</span>
            </button>
          </li>`,
        ).join("")}
      </ol>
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
  const stepKicker = qs<HTMLElement>(el, "#classroom-step-kicker");
  const stepTitleEl = qs<HTMLElement>(el, "#classroom-step-title");
  const stepSummaryEl = qs<HTMLElement>(el, "#classroom-step-summary");
  const stepQuestionEl = qs<HTMLElement>(el, "#classroom-step-question");
  const stepButtons = qsa<HTMLButtonElement>(el, ".classroom-step-btn");
  const live = qs<HTMLElement>(el, "#classroom-live");

  let running = false;
  let elapsedSec = 0;
  let startedAt = 0;
  let baseElapsed = 0;
  let currentStepIndex = -1;
  let finishedAnnounced = false;
  let destroyed = false;
  let enteredFullscreen = false;

  const announce = (message: string): void => {
    live.textContent = "";
    window.setTimeout(() => {
      if (!destroyed) live.textContent = message;
    }, 30);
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
    const step = CLASSROOM_STEPS[index];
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
    const { step, index } = stepForElapsed(clamped);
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
    if (running) {
      elapsedSec = Math.min(CLASSROOM_TOTAL_SEC, baseElapsed + (Date.now() - startedAt) / 1000);
      if (elapsedSec >= CLASSROOM_TOTAL_SEC) {
        elapsedSec = CLASSROOM_TOTAL_SEC;
        running = false;
        setToggleButton();
        if (!finishedAnnounced) {
          finishedAnnounced = true;
          announce(language === "en" ? "Time is up! Wrap up the lesson." : "40분 수업 시간이 끝났어요! 저장과 정리로 마무리해요.");
        }
      }
    }
    updateClockUi();
  };

  const startOrResume = (): void => {
    if (running) return;
    if (elapsedSec >= CLASSROOM_TOTAL_SEC) {
      elapsedSec = 0;
      finishedAnnounced = false;
    }
    running = true;
    baseElapsed = elapsedSec;
    startedAt = Date.now();
    setToggleButton();
    updateClockUi();
    announce(language === "en" ? "Lesson timer started." : "수업 타이머를 시작했어요.");
  };

  const pause = (): void => {
    if (!running) return;
    elapsedSec = Math.min(CLASSROOM_TOTAL_SEC, baseElapsed + (Date.now() - startedAt) / 1000);
    running = false;
    setToggleButton();
    updateClockUi();
    announce(language === "en" ? "Lesson timer paused." : "수업 타이머를 잠시 멈췄어요.");
  };

  toggleBtn.addEventListener("click", () => {
    if (running) pause();
    else startOrResume();
  });
  resetBtn.addEventListener("click", () => {
    running = false;
    elapsedSec = 0;
    baseElapsed = 0;
    finishedAnnounced = false;
    currentStepIndex = -1;
    setToggleButton();
    updateClockUi();
    announce(language === "en" ? "Lesson timer reset." : "수업 타이머를 처음으로 되돌렸어요.");
  });

  stepButtons.forEach((button, index) => {
    button.addEventListener("click", () => {
      const step = CLASSROOM_STEPS[index];
      elapsedSec = step.startMin * 60;
      baseElapsed = elapsedSec;
      startedAt = Date.now();
      finishedAnnounced = false;
      if (running) baseElapsed = elapsedSec;
      updateClockUi();
      announce(
        language === "en"
          ? `Jumped to step ${index + 1}: ${stepTitle(step, "en")}`
          : `${index + 1}단계로 이동했어요: ${stepTitle(step, "ko")}`,
      );
    });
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
          // Fullscreen may be blocked by the browser or an iframe policy.
        }
      })();
    });
    document.addEventListener("fullscreenchange", onFullscreenChange);
  }

  const interval = window.setInterval(tick, 250);
  setToggleButton();
  updateClockUi();

  return {
    el,
    destroy() {
      destroyed = true;
      window.clearInterval(interval);
      delete document.body.dataset.classroom;
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      if (enteredFullscreen && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    },
  };
}
