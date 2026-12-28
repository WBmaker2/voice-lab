import { acquireUnloadGuard, requestMainFileImport } from "../app/actions";
import { navigate } from "../app/router";
import { store } from "../app/store";
import { getDecodeContext } from "../audio/decode-context";
import { prepareRecordedClip } from "../audio/decode";
import {
  CaptureError,
  LEVEL_BAR_COUNT,
  RecorderSession,
  queryMicrophonePermission,
  type CaptureResult,
  type LevelInfo,
} from "../audio/capture";
import { formatClock, formatDuration } from "../domain/format";
import { confirmAction } from "./dialogs";
import { qs, qsa } from "./dom";
import { icon } from "./icons";
import type { View } from "./view";

type Phase = "idle" | "requesting" | "recording" | "stopping" | "error";

type ViewError = {
  code: CaptureError["code"] | "decode";
  title: string;
  message: string;
};

export function renderRecordView(): View {
  const el = document.createElement("div");
  el.className = "view record-view";
  const maxSec = store.settings.maxRecordSec;
  const autoStart = store.ui.autoStartRecord;
  store.ui.autoStartRecord = false;

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} 홈으로</a>
      <span class="step-tag">STEP 01 · RECORD</span>
    </div>

    <section class="record-console" id="record-console" data-state="idle" aria-labelledby="record-title">
      <header class="record-console__head">
        <p class="record-state">
          <span class="rec-dot" aria-hidden="true"></span>
          <span id="record-state-label">녹음 준비</span>
        </p>
        <p class="record-timer" aria-label="녹음 시간">
          <span id="timer-current" class="record-timer__now">0:00.0</span>
          <span class="record-timer__slash" aria-hidden="true">/</span>
          <span id="timer-max" class="record-timer__max">${formatClock(maxSec)}</span>
        </p>
      </header>

      <div class="record-stage">
        <h1 class="record-title" id="record-title">녹음을 준비해요</h1>
        <p class="record-instruction" id="record-instruction">
          녹음 시작을 누르면 브라우저가 마이크 권한을 한 번 물어봐요.
        </p>
        <p class="permission-hint" id="permission-hint">${icon("info", 14)} <span>마이크 권한 상태를 확인하는 중…</span></p>
      </div>

      <div class="level-panel" aria-label="입력 레벨 미터">
        <div class="level-bars" id="level-bars" aria-hidden="true">
          ${Array.from({ length: LEVEL_BAR_COUNT }, () => `<span class="level-bar"></span>`).join("")}
        </div>
        <div class="level-readout">
          <span class="level-readout__label" id="level-label">입력 레벨: 기다리는 중</span>
          <span class="level-readout__db" id="level-db">-- dB</span>
        </div>
        <p class="field-hint" id="level-hint">소리를 내면 막대와 숫자가 함께 움직여요. 마이크는 녹음 중일 때만 켜져요.</p>
      </div>

      <progress class="record-progress" id="record-progress" max="${maxSec}" value="0" aria-label="녹음 진행률"></progress>

      <div class="record-actions" id="record-actions"></div>

      <p class="record-privacy">${icon("lock", 14)} 녹음은 이 기기 메모리에만 있고 자동으로 저장되지 않아요.</p>
    </section>

    <div class="record-tips">
      <div class="tip-card"><span class="tip-card__num">01</span><strong>조용한 곳에서</strong><p>에어컨·선풍기 같은 배경 소리에서 조금 멀어지면 목소리가 또렷해져요.</p></div>
      <div class="tip-card"><span class="tip-card__num">02</span><strong>입에서 10~20cm</strong><p>마이크를 너무 가까이 대면 ‘픽’ 하는 소리가 날 수 있어요.</p></div>
      <div class="tip-card"><span class="tip-card__num">03</span><strong>1초 이상, 최대 ${maxSec}초</strong><p>“안녕, 나는 목소리 실험가야”처럼 짧은 문장을 또박또박 말해 보세요.</p></div>
    </div>

    <p class="visually-hidden" id="record-live" role="status" aria-live="polite" aria-atomic="true"></p>
  `;

  const consoleEl = qs<HTMLElement>(el, "#record-console");
  const stateLabel = qs<HTMLElement>(el, "#record-state-label");
  const titleEl = qs<HTMLElement>(el, "#record-title");
  const instructionEl = qs<HTMLElement>(el, "#record-instruction");
  const permissionHint = qs<HTMLElement>(el, "#permission-hint");
  const timerCurrent = qs<HTMLElement>(el, "#timer-current");
  const progress = qs<HTMLProgressElement>(el, "#record-progress");
  const levelBars = qsa<HTMLElement>(el, "#level-bars .level-bar");
  const levelLabel = qs<HTMLElement>(el, "#level-label");
  const levelDb = qs<HTMLElement>(el, "#level-db");
  const levelHint = qs<HTMLElement>(el, "#level-hint");
  const actions = qs<HTMLElement>(el, "#record-actions");
  const live = qs<HTMLElement>(el, "#record-live");

  let phase: Phase = "idle";
  let errorInfo: ViewError | null = null;
  let session: RecorderSession | null = null;
  let releaseUnload: (() => void) | null = null;
  let processing = false;
  let destroyed = false;
  let lastSpokenSecond = -1;
  let permissionStatus: PermissionStatus | null = null;
  let hintState: PermissionState | "unknown" = "unknown";

  progress.max = maxSec;

  const releaseUnloadGuard = (): void => {
    if (releaseUnload) {
      releaseUnload();
      releaseUnload = null;
    }
  };

  const announce = (message: string): void => {
    live.textContent = "";
    // A short delay makes repeated announcements reliable for screen readers.
    window.setTimeout(() => {
      if (!destroyed) live.textContent = message;
    }, 30);
  };

  const renderPermissionHint = (): void => {
    const target = permissionHint.querySelector("span");
    if (!target) return;
    if (hintState === "granted") target.textContent = "마이크 권한: 허용됨";
    else if (hintState === "denied") target.textContent = "마이크 권한: 차단됨 — 주소창의 마이크 아이콘에서 ‘허용’으로 바꿔 주세요.";
    else if (hintState === "prompt") target.textContent = "마이크 권한: 아직 묻지 않음 — 녹음 시작을 누를 때 한 번 물어봐요.";
    else target.textContent = "마이크 권한은 녹음 시작을 누를 때만 요청해요.";
  };

  const resetMeter = (): void => {
    levelBars.forEach((bar) => bar.classList.remove("is-on"));
    levelLabel.textContent = "입력 레벨: 기다리는 중";
    levelDb.textContent = "-- dB";
    levelHint.textContent = "소리를 내면 막대와 숫자가 함께 움직여요. 마이크는 녹음 중일 때만 켜져요.";
  };

  const updateMeter = (level: LevelInfo): void => {
    const active = Math.max(1, Math.min(LEVEL_BAR_COUNT, level.bars));
    levelBars.forEach((bar, index) => bar.classList.toggle("is-on", index < active));
    levelLabel.textContent = `입력 레벨: ${level.label}`;
    levelDb.textContent = `${Math.round(level.db)} dB`;
    levelHint.textContent = `지금 입력 레벨은 ‘${level.label}’이에요. 막대 수 ${active}/${LEVEL_BAR_COUNT}.`;
  };

  const setTimer = (elapsed: number): void => {
    const clamped = Math.min(maxSec, Math.max(0, elapsed));
    timerCurrent.textContent = formatDuration(clamped);
    progress.value = clamped;
    progress.setAttribute("aria-valuetext", `${clamped.toFixed(1)}초 / ${maxSec}초`);
  };

  const attachActionHandlers = (): void => {
    actions.querySelector<HTMLButtonElement>("#record-start-btn")?.addEventListener("click", () => {
      void handleStartClick();
    });
    actions.querySelector<HTMLButtonElement>("#record-stop-btn")?.addEventListener("click", () => {
      void finishRecordingManually();
    });
    actions.querySelector<HTMLButtonElement>("#record-cancel-btn")?.addEventListener("click", () => {
      cancelRecording();
    });
    actions.querySelector<HTMLButtonElement>("#record-upload-btn")?.addEventListener("click", () => {
      requestMainFileImport();
    });
  };

  const renderActions = (): void => {
    if (phase === "idle") {
      actions.innerHTML = `
        <div class="record-action-row">
          <button type="button" class="btn btn--primary btn--hero btn-pulse" id="record-start-btn">
            <span class="btn__icon">${icon("mic", 22)}</span>
            <span class="btn__text"><span class="btn__label">녹음 시작</span><span class="btn__sub">최대 ${maxSec}초</span></span>
          </button>
          <button type="button" class="btn btn--secondary" id="record-upload-btn">
            ${icon("upload", 18)} 오디오 파일 불러오기
          </button>
        </div>
      `;
    } else if (phase === "requesting") {
      actions.innerHTML = `
        <div class="record-action-row record-action-row--center">
          <button type="button" class="btn btn--ghost" id="record-cancel-btn">${icon("x", 18)} 취소</button>
        </div>
      `;
    } else if (phase === "recording") {
      actions.innerHTML = `
        <div class="record-action-row record-action-row--center">
          <button type="button" class="btn btn--recording btn--hero" id="record-stop-btn">
            <span class="btn__icon">${icon("stop", 22)}</span>
            <span class="btn__text"><span class="btn__label">녹음 정지</span><span class="btn__sub">지금 목소리로 변신 준비하기</span></span>
          </button>
          <button type="button" class="btn btn--ghost" id="record-cancel-btn">${icon("trash", 17)} 녹음 취소</button>
        </div>
      `;
    } else if (phase === "stopping") {
      actions.innerHTML = `
        <div class="record-action-row record-action-row--center">
          <p class="processing-line"><span class="spinner" aria-hidden="true"></span> 목소리를 정리하는 중…</p>
        </div>
      `;
    } else if (phase === "error" && errorInfo) {
      actions.innerHTML = `
        <div class="record-error-box" role="alert">
          <span class="record-error-box__icon">${icon("alert", 22)}</span>
          <div>
            <strong>${errorInfo.title}</strong>
            <p>${errorInfo.message}</p>
          </div>
        </div>
        <div class="record-action-row">
          <button type="button" class="btn btn--primary" id="record-start-btn">${icon("reset", 18)} 다시 시도</button>
          <button type="button" class="btn btn--secondary" id="record-upload-btn">${icon("upload", 18)} 오디오 파일 불러오기</button>
          <a class="btn btn--ghost" href="#/home">홈으로</a>
        </div>
      `;
    }
    attachActionHandlers();
  };

  const setPhase = (next: Phase): void => {
    phase = next;
    consoleEl.dataset.state = next;
    if (next === "idle") {
      stateLabel.textContent = "녹음 준비";
      titleEl.textContent = "녹음을 준비해요";
      instructionEl.textContent = "녹음 시작을 누르면 브라우저가 마이크 권한을 한 번 물어봐요.";
      instructionEl.hidden = false;
      permissionHint.hidden = false;
      resetMeter();
    } else if (next === "requesting") {
      stateLabel.textContent = "권한 요청 중";
      titleEl.textContent = "마이크를 사용해도 될까요?";
      instructionEl.textContent =
        "브라우저 위쪽이나 주소창 근처에 나타나는 안내에서 ‘허용’을 눌러 주세요. 허용하기 전에는 아무것도 녹음되지 않아요.";
      instructionEl.hidden = false;
      permissionHint.hidden = true;
    } else if (next === "recording") {
      stateLabel.textContent = "녹음 중";
      titleEl.textContent = "듣고 있어요";
      instructionEl.textContent = "마이크 가까이에서 또박또박 말해 보세요. 최대 시간이 되면 저절로 멈춰요.";
      instructionEl.hidden = false;
      permissionHint.hidden = true;
    } else if (next === "stopping") {
      stateLabel.textContent = "정리 중";
      titleEl.textContent = "목소리를 다듬고 있어요…";
      instructionEl.textContent = `최대 ${maxSec}초에 맞춰 자르고, 피크를 -1dBFS로 고르게 맞추는 중이에요.`;
      instructionEl.hidden = false;
      permissionHint.hidden = true;
    } else if (next === "error") {
      stateLabel.textContent = "녹음할 수 없어요";
      titleEl.textContent = errorInfo?.title ?? "마이크를 쓸 수 없어요";
      instructionEl.textContent = "";
      instructionEl.hidden = true;
      permissionHint.hidden = true;
    }
    renderActions();
    if (next === "recording") {
      // Move keyboard focus to the stop button so Space/Enter can end the take.
      window.setTimeout(() => {
        if (!destroyed && phase === "recording") actions.querySelector<HTMLButtonElement>("#record-stop-btn")?.focus();
      }, 0);
    } else if (next === "error") {
      window.setTimeout(() => {
        if (!destroyed && phase === "error") actions.querySelector<HTMLButtonElement>("#record-start-btn")?.focus();
      }, 0);
    }
  };

  const showError = (info: ViewError): void => {
    errorInfo = info;
    processing = false;
    releaseUnloadGuard();
    setPhase("error");
    announce(`${info.title}. ${info.message}`);
  };

  const handleCaptureError = (error: unknown): void => {
    if (destroyed) return;
    const captureError =
      error instanceof CaptureError
        ? error
        : new CaptureError("unknown", "마이크를 시작하지 못했어요. 잠시 후 다시 시도하거나, 아래에서 오디오 파일을 불러와 보세요.");
    if (captureError.code === "cancelled") return;
    const title =
      captureError.code === "permission"
        ? "마이크 권한이 필요해요"
        : captureError.code === "not-found"
          ? "마이크를 찾을 수 없어요"
          : captureError.code === "unsupported"
            ? "녹음을 지원하지 않아요"
            : "마이크를 쓸 수 없어요";
    showError({ code: captureError.code, title, message: captureError.message });
  };

  const handleCaptureResult = async (result: CaptureResult): Promise<void> => {
    if (destroyed || processing) return;
    processing = true;
    releaseUnloadGuard();
    announce("녹음이 끝났어요. 목소리를 다듬고 있어요.");
    if (phase !== "stopping") setPhase("stopping");
    try {
      const prepared = await prepareRecordedClip(getDecodeContext(), result.blob, store.settings.maxRecordSec);
      if (destroyed) return;
      session = null;
      store.installMainClip({
        buffer: prepared.buffer,
        source: "mic",
        warnings: prepared.warnings,
      });
      navigate("#/result");
    } catch (error) {
      if (destroyed) return;
      const info: ViewError =
        error instanceof Error
          ? { code: "decode", title: "녹음을 읽지 못했어요", message: error.message }
          : { code: "decode", title: "녹음을 읽지 못했어요", message: "다시 한 번 녹음해 주세요." };
      showError(info);
    }
  };

  const beginRecording = (): void => {
    if (destroyed) return;
    errorInfo = null;
    processing = false;
    lastSpokenSecond = -1;
    setTimer(0);
    setPhase("requesting");
    announce("마이크 권한을 요청하고 있어요.");
    const current = new RecorderSession();
    session = current;

    const onTick = (elapsed: number, limit: number): void => {
      if (destroyed || session !== current) return;
      if (phase === "requesting" && current.isRecording) {
        if (!releaseUnload) releaseUnload = acquireUnloadGuard();
        setPhase("recording");
        announce("녹음이 시작됐어요.");
      }
      if (phase !== "recording" && phase !== "stopping") return;
      setTimer(elapsed);
      const second = Math.floor(elapsed);
      if (second !== lastSpokenSecond && phase === "recording" && elapsed < limit) {
        lastSpokenSecond = second;
        announce(elapsed < 1 ? "녹음 중" : `녹음 중 ${second}초`);
      }
      if (elapsed >= limit && phase === "recording") {
        releaseUnloadGuard();
        setPhase("stopping");
        announce("최대 시간에 도달해 녹음을 멈췄어요.");
      }
    };

    const onComplete = (result: CaptureResult): void => {
      if (session !== current) return;
      void handleCaptureResult(result);
    };

    const onError = (error: CaptureError): void => {
      if (session !== current) return;
      handleCaptureError(error);
    };

    current
      .start(maxSec, {
        onTick,
        onLevel: (level) => {
          if (destroyed || session !== current) return;
          if (phase === "recording" || phase === "requesting") updateMeter(level);
        },
        onComplete,
        onError,
      })
      .then(() => {
        if (destroyed || session !== current) return;
        if (phase === "requesting" && current.isRecording) {
          if (!releaseUnload) releaseUnload = acquireUnloadGuard();
          setPhase("recording");
          announce("녹음이 시작됐어요.");
        }
      })
      .catch((error: unknown) => {
        if (session !== current) return;
        handleCaptureError(error);
      });
  };

  const finishRecordingManually = async (): Promise<void> => {
    if (phase !== "recording" || !session) return;
    const current = session;
    releaseUnloadGuard();
    setPhase("stopping");
    announce("녹음을 멈추고 목소리를 다듬고 있어요.");
    try {
      const result = await current.stop();
      await handleCaptureResult(result);
    } catch (error) {
      if (session !== current) return;
      handleCaptureError(error);
    }
  };

  const cancelRecording = (): void => {
    const current = session;
    session = null;
    if (current) current.cancel();
    releaseUnloadGuard();
    processing = false;
    errorInfo = null;
    setTimer(0);
    if (destroyed) return;
    setPhase("idle");
    announce("녹음을 취소했어요. 마이크를 껐어요.");
    window.setTimeout(() => {
      if (!destroyed && phase === "idle") actions.querySelector<HTMLButtonElement>("#record-start-btn")?.focus();
    }, 0);
  };

  const handleStartClick = async (): Promise<void> => {
    errorInfo = null;
    if (store.clip.original) {
      const ok = await confirmAction({
        title: "기존 목소리를 버리고 새로 녹음할까요?",
        message: "메모리에만 있던 목소리와 변신 결과, 대화 클립이 사라져요.",
        confirmLabel: "버리고 녹음 시작",
        cancelLabel: "취소",
        tone: "danger",
      });
      if (!ok) return;
      store.resetClip();
    }
    beginRecording();
  };

  // Permission state can be read without prompting; it is only informational.
  void queryMicrophonePermission().then(async (state) => {
    if (destroyed) return;
    hintState = state;
    renderPermissionHint();
    if (state !== "unknown") {
      try {
        const permissions = (navigator as Navigator & { permissions?: Permissions }).permissions;
        permissionStatus = (await permissions?.query({ name: "microphone" as PermissionName })) ?? null;
        permissionStatus?.addEventListener("change", () => {
          hintState = permissionStatus?.state ?? "unknown";
          renderPermissionHint();
        });
      } catch {
        // Permissions API is optional.
      }
    }
  });

  // Permission grant/deny in the browser UI should refresh the helper text.
  const onVisibility = (): void => {
    if (document.visibilityState === "visible" && phase === "idle") {
      void queryMicrophonePermission().then((state) => {
        if (destroyed) return;
        hintState = state;
        renderPermissionHint();
      });
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  const onPageHide = (): void => {
    if (session) {
      session.cancel();
      session = null;
    }
    releaseUnloadGuard();
  };
  window.addEventListener("pagehide", onPageHide);

  renderPermissionHint();
  setPhase("idle");

  if (autoStart) {
    // Called synchronously during the click that navigated here, preserving
    // the user gesture needed for getUserMedia.
    beginRecording();
  }

  return {
    el,
    destroy() {
      destroyed = true;
      if (session) {
        session.cancel();
        session = null;
      }
      releaseUnloadGuard();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      permissionStatus = null;
    },
  };
}
