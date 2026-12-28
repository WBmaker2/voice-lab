import { acquireUnloadGuard, requestMainFileImport } from "../app/actions";
import { navigate } from "../app/router";
import { store } from "../app/store";
import { getDecodeContext } from "../audio/decode-context";
import { prepareCaptureResult } from "../audio/decode";
import {
  CaptureError,
  LEVEL_BAR_COUNT,
  RecorderSession,
  queryMicrophonePermission,
  type CaptureErrorCode,
  type CaptureResult,
  type LevelInfo,
} from "../audio/capture";
import { formatClock, formatDuration } from "../domain/format";
import { getLanguage, tr } from "../i18n";
import { confirmAction } from "./dialogs";
import { qs, qsa } from "./dom";
import { icon } from "./icons";
import type { View } from "./view";

type Phase = "idle" | "requesting" | "recording" | "stopping" | "error";

type ViewError = {
  code: CaptureErrorCode | "decode";
  title: string;
  message: string;
};

function englishCaptureMessage(code: CaptureErrorCode, fallback: string): string {
  switch (code) {
    case "permission":
      return "Microphone permission was denied. Set the microphone permission to Allow in the browser's address bar, or load an audio file below instead.";
    case "not-found":
      return "No microphone was found. Check that one is connected, or load an audio file below instead.";
    case "busy":
      return "The microphone is not available right now. Close any other app using it and try again, or load an audio file below.";
    case "unsupported":
      return "This browser does not support recording. Load an audio file below instead.";
    case "empty":
      return "The recording could not be read. Please try again.";
    case "failed":
      return "Could not start recording. Please try again, or load an audio file below.";
    case "unknown":
      return "Could not start the microphone. Please try again, or load an audio file below.";
    default:
      return fallback;
  }
}

function englishPrepareMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("너무 짧")) return "The recording is too short. Please speak for at least one second.";
  if (message.includes("읽지 못")) return "The recording could not be read. Please try again.";
  if (message.includes("형식")) return "This file format cannot be read in the browser. Try MP3 or WAV.";
  return "The recording could not be prepared. Please try again.";
}

export function renderRecordView(): View {
  const el = document.createElement("div");
  el.className = "view record-view";
  const maxSec = store.settings.maxRecordSec;
  const autoStart = store.ui.autoStartRecord;
  store.ui.autoStartRecord = false;
  const en = getLanguage() === "en";

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} ${tr("홈으로", "Home")}</a>
      <span class="step-tag">STEP 01 · RECORD</span>
    </div>

    <section class="record-console" id="record-console" data-state="idle" aria-labelledby="record-title">
      <header class="record-console__head">
        <p class="record-state">
          <span class="rec-dot" aria-hidden="true"></span>
          <span id="record-state-label">${tr("녹음 준비", "Ready to record")}</span>
        </p>
        <p class="record-timer" aria-label="${tr("녹음 시간", "Recording time")}">
          <span id="timer-current" class="record-timer__now">0:00.0</span>
          <span class="record-timer__slash" aria-hidden="true">/</span>
          <span id="timer-max" class="record-timer__max">${formatClock(maxSec)}</span>
        </p>
      </header>

      <div class="record-stage">
        <h1 class="record-title" id="record-title">${tr("녹음을 준비해요", "Ready to record")}</h1>
        <p class="record-instruction" id="record-instruction">${tr(
          "녹음 시작을 누르면 브라우저가 마이크 권한을 한 번 물어봐요.",
          "When you press Start recording, the browser asks for microphone permission once.",
        )}</p>
        <p class="permission-hint" id="permission-hint">${icon("info", 14)} <span>${tr("마이크 권한 상태를 확인하는 중…", "Checking microphone permission…")}</span></p>
      </div>

      <div class="level-panel" aria-label="${tr("입력 레벨 미터", "Input level meter")}">
        <div class="level-bars" id="level-bars" aria-hidden="true">
          ${Array.from({ length: LEVEL_BAR_COUNT }, () => `<span class="level-bar"></span>`).join("")}
        </div>
        <div class="level-readout">
          <span class="level-readout__label" id="level-label">${tr("입력 레벨: 기다리는 중", "Input level: waiting")}</span>
          <span class="level-readout__db" id="level-db">-- dB</span>
        </div>
        <p class="field-hint" id="level-hint">${tr(
          "소리를 내면 막대와 숫자가 함께 움직여요. 마이크는 녹음 중일 때만 켜져요.",
          "Bars and numbers move as you speak. The microphone is on only while recording.",
        )}</p>
      </div>

      <progress class="record-progress" id="record-progress" max="${maxSec}" value="0" aria-label="${tr("녹음 진행률", "Recording progress")}"></progress>

      <div class="record-actions" id="record-actions"></div>

      <p class="record-privacy">${icon("lock", 14)} ${tr(
        "녹음은 이 기기 메모리에만 있고 자동으로 저장되지 않아요.",
        "Recordings stay in this device's memory and are never saved automatically.",
      )}</p>
    </section>

    <div class="record-tips">
      <div class="tip-card"><span class="tip-card__num">01</span><strong>${tr("조용한 곳에서", "Find a quiet spot")}</strong><p>${tr(
        "에어컨·선풍기 같은 배경 소리에서 조금 멀어지면 목소리가 또렷해져요.",
        "Step away from fans or air conditioners and your voice becomes clearer.",
      )}</p></div>
      <div class="tip-card"><span class="tip-card__num">02</span><strong>${tr("입에서 10~20cm", "10–20cm from your mouth")}</strong><p>${tr(
        "마이크를 너무 가까이 대면 ‘픽’ 하는 소리가 날 수 있어요.",
        "Putting the microphone too close can cause popping sounds.",
      )}</p></div>
      <div class="tip-card"><span class="tip-card__num">03</span><strong>${en ? `At least 1 second, up to ${maxSec}` : `1초 이상, 최대 ${maxSec}초`}</strong><p>${tr(
        "“안녕, 나는 목소리 실험가야”처럼 짧은 문장을 또박또박 말해 보세요.",
        "Say a short sentence clearly, like “Hello, I am a voice explorer.”",
      )}</p></div>
    </div>

    <p class="visually-hidden" id="record-live" role="status" aria-live="polite" aria-atomic="true"></p>
    <p class="visually-hidden" id="record-level-live" role="status" aria-live="polite" aria-atomic="true"></p>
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
  const levelLive = qs<HTMLElement>(el, "#record-level-live");

  let phase: Phase = "idle";
  let errorInfo: ViewError | null = null;
  let session: RecorderSession | null = null;
  let releaseUnload: (() => void) | null = null;
  let processing = false;
  let destroyed = false;
  let lastSpokenSecond = -1;
  let permissionStatus: PermissionStatus | null = null;
  let hintState: PermissionState | "unknown" = "unknown";
  let levelAnnouncement = { category: "", at: 0 };

  progress.max = maxSec;

  const levelLabelText = (level: LevelInfo): string => {
    if (!en) return level.label;
    const map: Record<LevelInfo["category"], string> = {
      silent: "very quiet",
      quiet: "quiet",
      normal: "normal",
      loud: "loud",
      "very-loud": "very loud",
    };
    return map[level.category];
  };

  const releaseUnloadGuard = (): void => {
    if (releaseUnload) {
      releaseUnload();
      releaseUnload = null;
    }
  };

  const announce = (message: string): void => {
    live.textContent = "";
    window.setTimeout(() => {
      if (!destroyed) live.textContent = message;
    }, 30);
  };

  const renderPermissionHint = (): void => {
    const target = permissionHint.querySelector("span");
    if (!target) return;
    if (en) {
      if (hintState === "granted") target.textContent = "Microphone permission: allowed";
      else if (hintState === "denied") target.textContent = "Microphone permission: blocked — set it to Allow from the address bar.";
      else if (hintState === "prompt") target.textContent = "Microphone permission: not asked yet — the browser asks once when you press Start.";
      else target.textContent = "Microphone permission is requested only when you press Start recording.";
      return;
    }
    if (hintState === "granted") target.textContent = "마이크 권한: 허용됨";
    else if (hintState === "denied") target.textContent = "마이크 권한: 차단됨 — 주소창의 마이크 아이콘에서 ‘허용’으로 바꿔 주세요.";
    else if (hintState === "prompt") target.textContent = "마이크 권한: 아직 묻지 않음 — 녹음 시작을 누를 때 한 번 물어봐요.";
    else target.textContent = "마이크 권한은 녹음 시작을 누를 때만 요청해요.";
  };

  const resetMeter = (): void => {
    levelBars.forEach((bar) => bar.classList.remove("is-on"));
    levelLabel.textContent = tr("입력 레벨: 기다리는 중", "Input level: waiting");
    levelDb.textContent = "-- dB";
    levelHint.textContent = tr(
      "소리를 내면 막대와 숫자가 함께 움직여요. 마이크는 녹음 중일 때만 켜져요.",
      "Bars and numbers move as you speak. The microphone is on only while recording.",
    );
  };

  const updateMeter = (level: LevelInfo): void => {
    const label = levelLabelText(level);
    const active = Math.max(1, Math.min(LEVEL_BAR_COUNT, level.bars));
    levelBars.forEach((bar, index) => bar.classList.toggle("is-on", index < active));
    levelLabel.textContent = en ? `Input level: ${label}` : `입력 레벨: ${label}`;
    levelDb.textContent = `${Math.round(level.db)} dB`;
    levelHint.textContent = en
      ? `Current input level is “${label}”. ${active}/${LEVEL_BAR_COUNT} bars lit.`
      : `지금 입력 레벨은 ‘${level.label}’이에요. 막대 수 ${active}/${LEVEL_BAR_COUNT}.`;
    if (phase === "recording") {
      const now = performance.now();
      if (level.category !== levelAnnouncement.category && (levelAnnouncement.category === "" || now - levelAnnouncement.at >= 1500)) {
        levelAnnouncement = { category: level.category, at: now };
        let message = en ? `Input level: ${label}.` : `입력 레벨: ${level.label}.`;
        if (level.category === "silent") message += en ? " Speak closer to the microphone." : " 마이크 가까이에서 말해 보세요.";
        if (level.category === "very-loud") message += en ? " Step back a little." : " 조금 떨어져서 말해 보세요.";
        levelLive.textContent = message;
      }
    }
  };

  const setTimer = (elapsed: number): void => {
    const clamped = Math.min(maxSec, Math.max(0, elapsed));
    timerCurrent.textContent = formatDuration(clamped);
    progress.value = clamped;
    progress.setAttribute("aria-valuetext", `${clamped.toFixed(1)} ${en ? "of" : "/"} ${maxSec}${en ? " seconds" : "초"}`);
  };

  const renderActions = (): void => {
    if (phase === "idle") {
      actions.innerHTML = `
        <div class="record-action-row">
          <button type="button" class="btn btn--primary btn--hero btn-pulse" id="record-start-btn">
            <span class="btn__icon">${icon("mic", 22)}</span>
            <span class="btn__text"><span class="btn__label">${tr("녹음 시작", "Start recording")}</span><span class="btn__sub">${en ? `Up to ${maxSec} seconds` : `최대 ${maxSec}초`}</span></span>
          </button>
          <button type="button" class="btn btn--secondary" id="record-upload-btn">
            ${icon("upload", 18)} ${tr("오디오 파일 불러오기", "Load an audio file")}
          </button>
        </div>
      `;
    } else if (phase === "requesting") {
      actions.innerHTML = `
        <div class="record-action-row record-action-row--center">
          <button type="button" class="btn btn--ghost" id="record-cancel-btn">${icon("x", 18)} ${tr("취소", "Cancel")}</button>
        </div>
      `;
    } else if (phase === "recording") {
      actions.innerHTML = `
        <div class="record-action-row record-action-row--center">
          <button type="button" class="btn btn--recording btn--hero" id="record-stop-btn">
            <span class="btn__icon">${icon("stop", 22)}</span>
            <span class="btn__text"><span class="btn__label">${tr("녹음 정지", "Stop recording")}</span><span class="btn__sub">${tr("지금 목소리로 변신 준비하기", "Use this voice for your experiment")}</span></span>
          </button>
          <button type="button" class="btn btn--ghost" id="record-cancel-btn">${icon("trash", 17)} ${tr("녹음 취소", "Discard take")}</button>
        </div>
      `;
    } else if (phase === "stopping") {
      actions.innerHTML = `
        <div class="record-action-row record-action-row--center">
          <p class="processing-line"><span class="spinner" aria-hidden="true"></span> ${tr("목소리를 정리하는 중…", "Preparing your voice…")}</p>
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
          <button type="button" class="btn btn--primary" id="record-start-btn">${icon("reset", 18)} ${tr("다시 시도", "Try again")}</button>
          <button type="button" class="btn btn--secondary" id="record-upload-btn">${icon("upload", 18)} ${tr("오디오 파일 불러오기", "Load an audio file")}</button>
          <a class="btn btn--ghost" href="#/home">${tr("홈으로", "Home")}</a>
        </div>
      `;
    }
    actions.querySelector<HTMLButtonElement>("#record-start-btn")?.addEventListener("click", () => void handleStartClick());
    actions.querySelector<HTMLButtonElement>("#record-stop-btn")?.addEventListener("click", () => void finishRecordingManually());
    actions.querySelector<HTMLButtonElement>("#record-cancel-btn")?.addEventListener("click", () => cancelRecording());
    actions.querySelector<HTMLButtonElement>("#record-upload-btn")?.addEventListener("click", () => requestMainFileImport());
  };

  const setPhase = (next: Phase): void => {
    phase = next;
    consoleEl.dataset.state = next;
    if (next === "idle") {
      stateLabel.textContent = tr("녹음 준비", "Ready to record");
      titleEl.textContent = tr("녹음을 준비해요", "Ready to record");
      instructionEl.textContent = tr(
        "녹음 시작을 누르면 브라우저가 마이크 권한을 한 번 물어봐요.",
        "When you press Start recording, the browser asks for microphone permission once.",
      );
      instructionEl.hidden = false;
      permissionHint.hidden = false;
      resetMeter();
    } else if (next === "requesting") {
      stateLabel.textContent = tr("권한 요청 중", "Asking permission");
      titleEl.textContent = tr("마이크를 사용해도 될까요?", "May we use your microphone?");
      instructionEl.textContent = tr(
        "브라우저 위쪽이나 주소창 근처에 나타나는 안내에서 ‘허용’을 눌러 주세요. 허용하기 전에는 아무것도 녹음되지 않아요.",
        "Choose Allow in the prompt at the top of the browser or near the address bar. Nothing is recorded before you allow it.",
      );
      instructionEl.hidden = false;
      permissionHint.hidden = true;
    } else if (next === "recording") {
      stateLabel.textContent = tr("녹음 중", "Recording");
      titleEl.textContent = tr("듣고 있어요", "Listening");
      instructionEl.textContent = tr(
        "마이크 가까이에서 또박또박 말해 보세요. 최대 시간이 되면 저절로 멈춰요.",
        "Speak clearly near the microphone. Recording stops automatically at the time limit.",
      );
      instructionEl.hidden = false;
      permissionHint.hidden = true;
    } else if (next === "stopping") {
      stateLabel.textContent = tr("정리 중", "Preparing");
      titleEl.textContent = tr("목소리를 다듬고 있어요…", "Preparing your voice…");
      instructionEl.textContent = en
        ? `Trimming to ${maxSec} seconds and normalising the peak to -1dBFS.`
        : `최대 ${maxSec}초에 맞춰 자르고, 피크를 -1dBFS로 고르게 맞추는 중이에요.`;
      instructionEl.hidden = false;
      permissionHint.hidden = true;
    } else if (next === "error") {
      stateLabel.textContent = tr("녹음할 수 없어요", "Cannot record");
      titleEl.textContent = errorInfo?.title ?? tr("마이크를 쓸 수 없어요", "Microphone unavailable");
      instructionEl.textContent = "";
      instructionEl.hidden = true;
      permissionHint.hidden = true;
    }
    renderActions();
    if (next === "recording") {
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
    const englishTitle =
      captureError.code === "permission"
        ? "Microphone permission needed"
        : captureError.code === "not-found"
          ? "No microphone found"
          : captureError.code === "unsupported"
            ? "Recording is not supported"
            : "Microphone unavailable";
    const koreanTitle =
      captureError.code === "permission"
        ? "마이크 권한이 필요해요"
        : captureError.code === "not-found"
          ? "마이크를 찾을 수 없어요"
          : captureError.code === "unsupported"
            ? "녹음을 지원하지 않아요"
            : "마이크를 쓸 수 없어요";
    showError({
      code: captureError.code,
      title: en ? englishTitle : koreanTitle,
      message: en ? englishCaptureMessage(captureError.code, captureError.message) : captureError.message,
    });
  };

  const handleCaptureResult = async (result: CaptureResult): Promise<void> => {
    if (destroyed || processing) return;
    processing = true;
    releaseUnloadGuard();
    announce(tr("녹음이 끝났어요. 목소리를 다듬고 있어요.", "Recording finished. Preparing your voice."));
    if (phase !== "stopping") setPhase("stopping");
    try {
      const prepared = await prepareCaptureResult(getDecodeContext(), result, store.settings.maxRecordSec);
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
      const info: ViewError = en
        ? { code: "decode", title: "Could not read the recording", message: englishPrepareMessage(error) }
        : error instanceof Error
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
    levelAnnouncement = { category: "", at: 0 };
    levelLive.textContent = "";
    setTimer(0);
    setPhase("requesting");
    announce(tr("마이크 권한을 요청하고 있어요.", "Asking for microphone permission."));
    const current = new RecorderSession();
    session = current;

    const onTick = (elapsed: number, limit: number): void => {
      if (destroyed || session !== current) return;
      if (phase === "requesting" && current.isRecording) {
        if (!releaseUnload) releaseUnload = acquireUnloadGuard();
        setPhase("recording");
        announce(tr("녹음이 시작됐어요.", "Recording started."));
      }
      if (phase !== "recording" && phase !== "stopping") return;
      setTimer(elapsed);
      const second = Math.floor(elapsed);
      if (second !== lastSpokenSecond && phase === "recording" && elapsed < limit) {
        lastSpokenSecond = second;
        if (en) announce(elapsed < 1 ? "Recording" : `Recording ${second} ${second === 1 ? "second" : "seconds"}`);
        else announce(elapsed < 1 ? "녹음 중" : `녹음 중 ${second}초`);
      }
      if (elapsed >= limit && phase === "recording") {
        releaseUnloadGuard();
        setPhase("stopping");
        announce(tr("최대 시간에 도달해 녹음을 멈췄어요.", "Reached the time limit, so recording stopped."));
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
          announce(tr("녹음이 시작됐어요.", "Recording started."));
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
    announce(tr("녹음을 멈추고 목소리를 다듬고 있어요.", "Stopping and preparing your voice."));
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
    announce(tr("녹음을 취소했어요. 마이크를 껐어요.", "Recording cancelled. The microphone is off."));
    window.setTimeout(() => {
      if (!destroyed && phase === "idle") actions.querySelector<HTMLButtonElement>("#record-start-btn")?.focus();
    }, 0);
  };

  const handleStartClick = async (): Promise<void> => {
    errorInfo = null;
    if (store.clip.original) {
      const ok = await confirmAction({
        title: tr("기존 목소리를 버리고 새로 녹음할까요?", "Discard the existing voice and record a new one?"),
        message: tr(
          "메모리에만 있던 목소리와 변신 결과, 대화 클립이 사라져요.",
          "The voice, results and dialogue clips in memory will disappear.",
        ),
        confirmLabel: tr("버리고 녹음 시작", "Discard and record"),
        cancelLabel: tr("취소", "Cancel"),
        tone: "danger",
      });
      if (!ok) return;
      store.resetClip();
    }
    beginRecording();
  };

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

  if (autoStart) beginRecording();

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
