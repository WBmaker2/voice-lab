import { requestMainFileImport, startNewRecordingFlow } from "../app/actions";
import { SETTINGS_CHANGED_EVENT } from "../app/events";
import { navigate } from "../app/router";
import { store } from "../app/store";
import { formatDuration } from "../domain/format";
import { cloneParams } from "../domain/params";
import { CORE_PRESETS, EASY_PRESET_IDS, EXTRA_PRESETS, getPreset, isPresetId, presetLabel } from "../domain/presets";
import type { SavedProjectMeta, Settings } from "../domain/types";
import { getLanguage, tr } from "../i18n";
import { confirmAction } from "./dialogs";
import { escapeHtml, qs } from "./dom";
import { icon } from "./icons";
import { presetCardHtml } from "./preset-ui";
import { showToast } from "./toast";
import type { View } from "./view";

function dialTicks(): string {
  const parts: string[] = [];
  const cx = 180;
  const cy = 180;
  for (let i = 0; i < 72; i += 1) {
    const angle = (i / 72) * Math.PI * 2 - Math.PI / 2;
    const major = i % 6 === 0;
    const r1 = major ? 158 : 165;
    const r2 = 174;
    const x1 = cx + Math.cos(angle) * r1;
    const y1 = cy + Math.sin(angle) * r1;
    const x2 = cx + Math.cos(angle) * r2;
    const y2 = cy + Math.sin(angle) * r2;
    parts.push(
      `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke-width="${major ? 1.6 : 1}" opacity="${major ? 0.82 : 0.38}"/>`,
    );
  }
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2 - Math.PI / 2 + 0.18;
    const x = cx + Math.cos(angle) * 142;
    const y = cy + Math.sin(angle) * 142;
    parts.push(`<circle class="dial-node dial-node--${i + 1}" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${i === 0 ? 5.5 : 3.6}" />`);
  }
  return `<svg class="dial-svg" viewBox="0 0 360 360" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
    <circle cx="180" cy="180" r="152" stroke-width="1.2" opacity="0.36"/>
    <circle cx="180" cy="180" r="150" stroke-width="1" opacity="0.22" stroke-dasharray="2 7"/>
    <g class="dial-ticks">${parts.filter((p) => p.startsWith("<line")).join("")}</g>
    <g class="dial-nodes">${parts.filter((p) => p.startsWith("<circle")).join("")}</g>
    <path d="M 54.8 250.3 A 146 146 0 0 1 67.2 105.2" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" opacity="0.85"/>
    <circle cx="67.2" cy="105.2" r="4.5" fill="var(--accent)" stroke="none"/>
  </svg>`;
}

function resumeSectionHtml(): string {
  if (!store.clip.original) return "";
  const language = getLanguage();
  const en = language === "en";
  const sourceText =
    store.clip.originalSource === "file"
      ? en
        ? "Voice loaded from a file"
        : "파일에서 불러온 목소리"
      : en
        ? "Voice recorded with the microphone"
        : "마이크로 녹음한 목소리";
  const resultText = store.clip.result
    ? en
      ? `${store.clip.presetId ? presetLabel(getPreset(store.clip.presetId), language) : "Lab recipe"} result is ready`
      : `${store.clip.presetId ? getPreset(store.clip.presetId).label : "실험실 설정"} 결과가 준비돼 있어요`
    : en
      ? "Not transformed yet"
      : "아직 변신하기 전이에요";
  return `
    <section class="resume-strip" aria-labelledby="resume-title" data-resume>
      <span class="resume-strip__icon">${icon(store.clip.originalSource === "file" ? "folder" : "mic", 22)}</span>
      <div class="resume-strip__copy">
        <p class="eyebrow">${tr("메모리에 준비된 목소리", "VOICE READY IN MEMORY")}</p>
        <h2 id="resume-title">${formatDuration(store.clip.durationSec)} · ${resultText}</h2>
        <p class="resume-strip__meta">
          <span>${sourceText}</span>
          <span class="resume-strip__file" data-clip-name></span>
        </p>
      </div>
      <div class="resume-strip__actions">
        <a class="btn btn--primary btn--small" href="#/result">${icon("play", 16)} ${tr("이어서 변신하기", "Continue transforming")}</a>
        <button type="button" class="btn btn--ghost btn--small" data-discard-clip>${icon("trash", 16)} ${tr("버리기", "Discard")}</button>
      </div>
    </section>
  `;
}

function projectLockerHtml(): string {
  if (!store.settings.saveProjects) return "";
  return `
    <section class="panel project-panel" id="project-panel" aria-labelledby="project-title">
      <header class="panel-head panel-head--wrap">
        <div>
          <p class="eyebrow">PROJECT LOCKER</p>
          <h2 id="project-title" class="panel-title panel-title--small">${icon("folder", 18)} ${tr("이 기기에 저장한 프로젝트", "Projects saved on this device")}</h2>
        </div>
        <p class="share-note">${tr("선택 기능 · 이 브라우저에만 저장 · 서버 전송 없음", "Optional · this browser only · no uploads")}</p>
      </header>
      <p class="field-hint">${tr(
        "켜 둔 동안에만 현재 목소리와 효과 설정을 이 브라우저(IndexedDB)에 저장해요. 오디오는 이 기기를 떠나지 않으며 언제든 모두 지울 수 있어요.",
        "While enabled, the current voice and effect settings are stored in this browser (IndexedDB). Audio never leaves this device, and you can delete everything anytime.",
      )}</p>
      <div class="project-save-row">
        <label class="visually-hidden" for="project-name">${tr("프로젝트 이름", "Project name")}</label>
        <input type="text" id="project-name" class="text-input" maxlength="40" autocomplete="off" placeholder="${tr("프로젝트 이름 (예: 3모둠 로봇)", "Project name (e.g. Group 3 robot)")}" />
        <button type="button" class="btn btn--secondary btn--small" id="project-save" ${store.clip.original ? "" : "disabled"}>${icon("pin", 16)} ${tr("현재 목소리 저장", "Save current voice")}</button>
      </div>
      <p class="field-hint" id="project-save-hint">${store.clip.original ? tr(`현재 목소리(${formatDuration(store.clip.durationSec)})를 저장할 수 있어요.`, `You can save the current voice (${formatDuration(store.clip.durationSec)}).`) : tr("저장할 목소리가 없어요. 먼저 녹음하거나 파일을 불러와 주세요.", "No voice to save yet. Record or load a file first.")}</p>
      <div class="project-list" id="project-list" aria-live="polite">
        <p class="field-hint">${tr("목록을 불러오는 중…", "Loading list…")}</p>
      </div>
      <div class="project-footer">
        <button type="button" class="btn btn--ghost btn--small" id="project-clear-all">${icon("trash", 16)} ${tr("저장한 프로젝트 모두 삭제", "Delete all saved projects")}</button>
      </div>
    </section>
  `;
}

export function renderHome(): View {
  const el = document.createElement("div");
  el.className = "view home-view";
  const maxSec = store.settings.maxRecordSec;
  const clip = store.clip;
  const en = getLanguage() === "en";
  const easy = store.settings.easyMode;
  const homeCore = easy ? CORE_PRESETS.filter((preset) => EASY_PRESET_IDS.includes(preset.id)) : CORE_PRESETS;

  el.innerHTML = `
    <section class="hero-console" aria-labelledby="hero-title">
      <div class="hero-console__copy">
        <p class="console-status">
          <span class="led led--on" aria-hidden="true"></span>
          <span>LOCAL AUDIO LAB</span>
          <span class="console-status__sep" aria-hidden="true">/</span>
          <span>44.1kHz · MONO</span>
        </p>
        <h1 id="hero-title" class="hero-title">
          <span class="hero-title__line">${tr("10초의 목소리,", "Ten seconds of voice,")}</span>
          <span class="hero-title__line hero-title__line--accent">${easy ? tr("네 가지 변신.", "four voices.") : tr("아홉 가지 세계.", "nine sonic worlds.")}</span>
        </h1>
        <p class="hero-lead">
          ${tr(
            "녹음 버튼을 누르고 말해 보세요. 다람쥐부터 우주까지, 내 목소리가 어떻게 달라지는지 직접 듣고 파형으로 비교해요.",
            "Press record and say something. From Chipmunk to Space, hear how your voice changes and compare the waveforms side by side.",
          )}
        </p>

        <div class="hero-actions">
          <button type="button" class="btn btn--primary btn--hero btn-pulse" id="home-record-btn">
            <span class="btn__icon">${icon("mic", 22)}</span>
            <span class="btn__text">
              <span class="btn__label">${tr("녹음 시작", "Start recording")}</span>
              <span class="btn__sub" id="home-record-limit">${
                en ? `Up to ${maxSec}s · asks only when pressed` : `최대 ${maxSec}초 · 권한은 누를 때만`
              }</span>
            </span>
          </button>
          <button type="button" class="btn btn--secondary btn--hero" id="home-upload-btn">
            <span class="btn__icon">${icon("upload", 21)}</span>
            <span class="btn__text">
              <span class="btn__label">${tr("오디오 파일 불러오기", "Load an audio file")}</span>
              <span class="btn__sub">${tr("MP3 · WAV · M4A · OGG · 20MB 이하", "MP3 · WAV · M4A · OGG · under 20MB")}</span>
            </span>
          </button>
        </div>

        <ul class="hero-facts" aria-label="${tr("개인정보와 이용 안내", "Privacy and usage notes")}">
          <li>${icon("lock", 15)} ${tr("이 기기에서만 변신해요 · 서버로 보내지 않아요", "Transforms only on this device · never uploaded")}</li>
          <li>${icon("clock", 15)} ${tr("클립은 메모리에만 · 새로고침하면 사라져요", "Clips live in memory · gone on refresh")}</li>
          <li>${icon("shield", 15)} ${tr("타인의 목소리는 꼭 허락을 받고 녹음해요", "Always get permission before recording someone else")}</li>
        </ul>
      </div>

      <div class="hero-machine" aria-hidden="true">
        <div class="dial">
          ${dialTicks()}
          <div class="dial-core">
            <span class="dial-core__label">VOICE IN</span>
            <div class="eq-bars">
              ${Array.from({ length: 13 }, (_, i) => `<i class="eq-bar eq-bar--${i + 1}"></i>`).join("")}
            </div>
            <span class="dial-core__sub">${easy ? "4 VOICES OUT" : "9 VOICES OUT"}</span>
          </div>
          <span class="dial-tag dial-tag--top">REC READY</span>
          <span class="dial-tag dial-tag--bottom">NO UPLOAD</span>
        </div>
        <p class="machine-caption"><span>01</span> ${tr("준비", "Ready")} <span>→</span> <span>02</span> ${tr("변신", "Transform")} <span>→</span> <span>03</span> ${tr("비교·저장", "Compare & save")}</p>
      </div>
    </section>

    <div data-resume-slot>${resumeSectionHtml()}</div>
    ${projectLockerHtml()}

    <section class="section preset-section" aria-labelledby="preset-title">
      <header class="section-head">
        <div>
          <p class="eyebrow">TRANSFORM CARDS</p>
          <h2 id="preset-title" class="section-title">${easy ? tr("목소리를 바꾸는 네 가지 카드", "Four cards that change your voice") : tr("목소리를 바꾸는 다섯 가지 카드", "Five cards that change your voice")}</h2>
        </div>
        <p class="section-lead">${tr(
          "목소리를 준비한 뒤 결과 화면에서 카드를 고르면 바로 변신해요. 카드마다 무엇을 바꾸는지 먼저 읽어 보세요.",
          "Prepare a voice, then pick a card on the result screen to transform it. Read what each card changes first.",
        )}</p>
      </header>
      <div class="preset-grid preset-grid--core">
        ${homeCore.map((preset, index) => presetCardHtml(preset, index)).join("")}
      </div>
    </section>

    <section class="section preset-section preset-section--extra" aria-labelledby="extra-title">
      <header class="section-head section-head--compact">
        <div>
          <p class="eyebrow">MORE EFFECTS</p>
          <h2 id="extra-title" class="section-title">${tr("더 많은 변신", "More transformations")}</h2>
        </div>
        <p class="section-lead">${tr(
          "긴 리버브부터 세 겹 합창까지, 공간과 겹침을 더하는 네 가지 효과도 준비했어요.",
          "From long reverb to a three-voice chorus, four more effects add space and overlap.",
        )}</p>
      </header>
      <div class="preset-grid preset-grid--extra">
        ${EXTRA_PRESETS.map((preset, index) => presetCardHtml(preset, index + 5)).join("")}
      </div>
    </section>

    <section class="section steps-section" aria-labelledby="steps-title">
      <header class="section-head section-head--compact">
        <div>
          <p class="eyebrow">HOW IT WORKS</p>
          <h2 id="steps-title" class="section-title">${tr("세 번의 클릭으로 끝나는 소리 실험", "A sound experiment in three steps")}</h2>
        </div>
      </header>
      <ol class="step-console">
        <li class="step-card">
          <span class="step-card__num">01</span>
          <span class="step-card__icon">${icon("mic", 22)}</span>
          <h3>${tr("준비", "Prepare")}</h3>
          <p>${tr(
            `녹음하거나 오디오 파일을 불러와요. 길게 말해도 최대 ${maxSec}초에서 자르고, 피크를 -1dBFS로 고르게 맞춰요.`,
            `Record or load an audio file. Long takes are trimmed to ${maxSec} seconds and peak-normalised to -1dBFS.`,
          )}</p>
        </li>
        <li class="step-card">
          <span class="step-card__num">02</span>
          <span class="step-card__icon">${icon("flask", 22)}</span>
          <h3>${tr("변신", "Transform")}</h3>
          <p>${tr(
            "프리셋 카드를 고르거나 실험실에서 속도·로봇 변조·에코·톤·음량을 직접 조절해요. 결과는 자동으로 재생되지 않아요.",
            "Pick a preset card or adjust rate, robot wobble, echo, tone and volume in the Lab. Results never auto-play.",
          )}</p>
        </li>
        <li class="step-card">
          <span class="step-card__num">03</span>
          <span class="step-card__icon">${icon("download", 22)}</span>
          <h3>${tr("비교·저장", "Compare & save")}</h3>
          <p>${tr(
            "원본과 변신을 번갈아 듣고 파형·주파수 지도·수치로 비교해요. 마음에 들면 WAV나 파형 카드 PNG로 내려받아요.",
            "A/B listen and compare waveforms, frequency maps and numbers. When you like it, save a WAV or PNG waveform card.",
          )}</p>
        </li>
      </ol>
    </section>

    <section class="section explore-section" aria-labelledby="explore-title">
      <header class="section-head section-head--compact">
        <div>
          <p class="eyebrow">KEEP EXPLORING</p>
          <h2 id="explore-title" class="section-title">${tr("더 깊이 실험하고 싶다면", "Want to go deeper?")}</h2>
        </div>
      </header>
      <div class="link-tiles">
        <a class="link-tile" href="#/lab" data-preset="robot">
          <span class="link-tile__icon">${icon("flask", 24)}</span>
          <span class="link-tile__eyebrow">CUSTOM LAB</span>
          <strong>${tr("커스텀 실험실", "Custom Lab")}</strong>
          <span>${tr(
            "속도·로봇 변조·에코·톤·음량과 고급 효과를 직접 맞추고, 효과 설정만 담은 링크로 친구와 같은 실험을 해 보세요.",
            "Adjust rate, robot wobble, echo, tone, volume and advanced effects, then share the recipe as a link with no audio inside.",
          )}</span>
          <span class="link-tile__cta">${tr("실험실 열기", "Open the Lab")} ${icon("arrow-right", 16)}</span>
        </a>
        <a class="link-tile" href="#/missions" data-preset="whisper">
          <span class="link-tile__icon">${icon("pin", 24)}</span>
          <span class="link-tile__eyebrow">INQUIRY MISSIONS</span>
          <strong>${tr("탐구 미션·관찰 노트", "Inquiry missions & notes")}</strong>
          <span>${tr(
            "네 가지 미션으로 파형과 주파수 지도를 관찰하고, 기록을 PNG 카드나 A4 인쇄물로 남겨요.",
            "Four missions for observing waveforms and frequency maps, with notes saved as PNG cards or A4 printouts.",
          )}</span>
          <span class="link-tile__cta">${tr("탐구 미션 열기", "Open missions")} ${icon("arrow-right", 16)}</span>
        </a>
        <a class="link-tile" href="#/quiz" data-preset="chorus">
          <span class="link-tile__icon">${icon("lightbulb", 24)}</span>
          <span class="link-tile__eyebrow">SOUND QUIZ</span>
          <strong>${tr("소리 원리 퀴즈", "Sound principles quiz")}</strong>
          <span>${tr(
            "속도와 높이, 필터, 에코, 로봇 진동에 대한 4문항을 풀며 방금 들은 변화의 이유를 확인해요.",
            "Four questions on speed and pitch, filters, echo and robot wobble to check why the sound changed.",
          )}</span>
          <span class="link-tile__cta">${tr("퀴즈 풀기", "Take the quiz")} ${icon("arrow-right", 16)}</span>
        </a>
        <a class="link-tile" href="#/class" data-preset="cave">
          <span class="link-tile__icon">${icon("book", 24)}</span>
          <span class="link-tile__eyebrow">CLASSROOM KIT</span>
          <strong>${tr("교사용 수업 카드", "Teacher lesson card")}</strong>
          <span>${tr(
            "녹음부터 원리 정리까지 40분 수업 흐름·관찰 질문·오개념 점검·루브릭을 A4 한 장으로 인쇄해 바로 써요.",
            "Print the 40-minute flow, observation questions, misconception checks and rubric on one A4 page.",
          )}</span>
          <span class="link-tile__cta">${tr("수업 카드 보기", "View lesson card")} ${icon("arrow-right", 16)}</span>
        </a>
        <a class="link-tile" href="#/classroom" data-preset="space">
          <span class="link-tile__icon">${icon("clock", 24)}</span>
          <span class="link-tile__eyebrow">CLASSROOM MODE</span>
          <strong>${tr("40분 수업 모드", "40-minute class mode")}</strong>
          <span>${tr(
            "프로젝터에 띄워 놓고 타이머로 단계별 활동과 관찰 질문을 진행해요. 모둠 순환과 발표 모드도 지원해요.",
            "Run each step with a 40-minute timer and focus questions on a projector. Group rotation and present mode included.",
          )}</span>
          <span class="link-tile__cta">${tr("수업 모드 열기", "Open class mode")} ${icon("arrow-right", 16)}</span>
        </a>
        <a class="link-tile" href="#/story" data-preset="bathroom">
          <span class="link-tile__icon">${icon("book", 24)}</span>
          <span class="link-tile__eyebrow">STORY BOARD</span>
          <strong>${tr("스토리 보드 (4슬롯)", "Story board (4 slots)")}</strong>
          <span>${tr(
            "네 목소리에 효과와 자막을 붙이고 빗소리·바람 같은 배경음과 함께 하나의 이야기 장면으로 합쳐요. WAV와 SRT 자막으로 저장해요.",
            "Add effects and subtitles to four voices, mix synthesized rain or wind, and join them into one scene. Export WAV and SRT subtitles.",
          )}</span>
          <span class="link-tile__cta">${tr("스토리 보드 열기", "Open story board")} ${icon("arrow-right", 16)}</span>
        </a>
      </div>
    </section>

    <aside class="safety-banner" aria-label="${tr("안전하고 바르게 쓰기", "Safe and kind use")}">
      <span class="safety-banner__icon">${icon("shield", 24)}</span>
      <div>
        <strong>${tr("목소리도 개인정보처럼 다뤄요.", "Treat a voice like personal information.")}</strong>
        <p>${tr(
          "친구나 가족의 목소리는 꼭 허락을 받고 녹음하세요. 큰 소리로 오래 듣지 말고, 학교 공용 기기에서는 사용 후 새로 녹음으로 메모리 속 클립을 지워 주세요.",
          "Always ask before recording friends or family. Do not listen loudly for long, and on shared devices use New recording to clear memory clips.",
        )}</p>
      </div>
      <a class="btn btn--ghost btn--small" href="#/help">${tr("안전 안내 보기", "Safety guide")}</a>
    </aside>
  `;

  const nameSlot = el.querySelector<HTMLElement>("[data-clip-name]");
  if (nameSlot && clip.originalSource === "file" && clip.originalName) {
    // File names are always written with textContent — never as HTML.
    nameSlot.textContent = `· ${clip.originalName}`;
  }

  qs<HTMLButtonElement>(el, "#home-record-btn").addEventListener("click", () => {
    void startNewRecordingFlow();
  });
  qs<HTMLButtonElement>(el, "#home-upload-btn").addEventListener("click", requestMainFileImport);

  const onDiscard = async (): Promise<void> => {
    const ok = await confirmAction({
      title: tr("준비된 목소리를 버릴까요?", "Discard the prepared voice?"),
      message: tr(
        "메모리에만 있던 목소리와 변신 결과, 대화 클립이 사라져요. 이미 내려받은 파일은 그대로 남아요.",
        "The voice, results and dialogue clips in memory will disappear. Files you already downloaded stay on your device.",
      ),
      confirmLabel: tr("버리기", "Discard"),
      cancelLabel: tr("취소", "Cancel"),
      tone: "danger",
    });
    if (!ok) return;
    store.resetClip();
    const slot = el.querySelector<HTMLElement>("[data-resume-slot]");
    if (slot) slot.innerHTML = "";
    showToast(tr("메모리 속 목소리를 버렸어요.", "Discarded the voice in memory."), "success");
  };

  el.querySelectorAll<HTMLButtonElement>("[data-discard-clip]").forEach((button) => {
    button.addEventListener("click", () => void onDiscard());
  });

  const onSettings = (event: Event): void => {
    const settings = (event as CustomEvent<Settings>).detail ?? store.settings;
    const limit = el.querySelector<HTMLElement>("#home-record-limit");
    if (limit) {
      limit.textContent =
        getLanguage() === "en"
          ? `Up to ${settings.maxRecordSec}s · asks only when pressed`
          : `최대 ${settings.maxRecordSec}초 · 권한은 누를 때만`;
    }
  };
  window.addEventListener(SETTINGS_CHANGED_EVENT, onSettings);

  // --- Optional on-device project locker (IndexedDB) ---------------------
  let destroyed = false;
  let loadingProjectId: string | null = null;
  const projectList = el.querySelector<HTMLElement>("#project-list");
  const projectSaveBtn = el.querySelector<HTMLButtonElement>("#project-save");
  const projectNameInput = el.querySelector<HTMLInputElement>("#project-name");
  const projectClearBtn = el.querySelector<HTMLButtonElement>("#project-clear-all");

  const formatSavedAt = (ts: number): string =>
    new Date(ts).toLocaleString(en ? "en-US" : "ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  const renderProjectList = (items: SavedProjectMeta[]): void => {
    if (!projectList) return;
    if (items.length === 0) {
      projectList.innerHTML = `<p class="field-hint">${tr("아직 저장한 프로젝트가 없어요.", "No saved projects yet.")}</p>`;
      return;
    }
    projectList.innerHTML = items
      .map((item) => {
        const presetText = item.presetId && isPresetId(item.presetId) ? presetLabel(getPreset(item.presetId), getLanguage()) : item.resultParams ? tr("실험실 설정", "Lab recipe") : tr("변신 전", "Not transformed");
        const busy = loadingProjectId === item.id;
        return `
          <article class="project-row" data-project-id="${escapeHtml(item.id)}">
            <div class="project-row__info">
              <strong>${escapeHtml(item.name)}</strong>
              <span>${formatDuration(item.durationSec)} · ${escapeHtml(presetText)} · ${escapeHtml(formatSavedAt(item.savedAt))}${item.originalName ? ` · ${escapeHtml(item.originalName)}` : ""}</span>
            </div>
            <div class="project-row__actions">
              <button type="button" class="btn btn--secondary btn--small" data-project-load="${escapeHtml(item.id)}" ${busy ? "disabled" : ""}>${busy ? tr("여는 중…", "Opening…") : tr("불러오기", "Open")}</button>
              <button type="button" class="btn btn--ghost btn--small" data-project-delete="${escapeHtml(item.id)}" ${busy ? "disabled" : ""}>${icon("trash", 15)} ${tr("삭제", "Delete")}</button>
            </div>
          </article>`;
      })
      .join("");
  };

  const refreshProjects = async (): Promise<void> => {
    if (!projectList) return;
    const projects = await import("../storage/projects");
    if (!projects.projectsSupported()) {
      projectList.innerHTML = `<p class="field-hint">${tr("이 브라우저에서는 프로젝트 보관함을 쓸 수 없어요.", "The project locker is not available in this browser.")}</p>`;
      return;
    }
    const items = await projects.listProjects();
    if (!destroyed) renderProjectList(items);
  };

  const saveCurrentProject = async (): Promise<void> => {
    const original = store.clip.original;
    if (!original) return;
    const fallbackName = store.clip.originalName
      ? store.clip.originalName.replace(/\.[^.]+$/, "")
      : tr(`프로젝트 ${new Date().toLocaleDateString("ko-KR")}`, `Project ${new Date().toLocaleDateString("en-US")}`);
    const name = projectNameInput?.value.trim() || fallbackName;
    const pcm: Float32Array[] = [];
    for (let ch = 0; ch < original.numberOfChannels; ch += 1) {
      pcm.push(new Float32Array(original.getChannelData(ch)));
    }
    const projects = await import("../storage/projects");
    const record = projects.buildProjectRecord({
      name,
      pcm,
      sampleRate: original.sampleRate,
      durationSec: original.duration,
      originalSource: store.clip.originalSource ?? "file",
      originalName: store.clip.originalName,
      presetId: store.clip.presetId,
      resultParams: store.clip.resultParams ? cloneParams(store.clip.resultParams) : null,
    });
    const ok = await projects.saveProject(record);
    if (!ok) {
      showToast(tr("프로젝트를 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.", "Could not save the project. Check browser storage."), "error", 4200);
      return;
    }
    if (projectNameInput) projectNameInput.value = "";
    showToast(tr(`‘${name}’ 프로젝트를 이 기기에 저장했어요.`, `Saved “${name}” on this device.`), "success", 3600);
    await refreshProjects();
  };

  const openProject = async (id: string): Promise<void> => {
    if (loadingProjectId) return;
    loadingProjectId = id;
    await refreshProjects();
    try {
      const projects = await import("../storage/projects");
      const record = await projects.loadProject(id);
      if (!record || record.pcm.length === 0) {
        showToast(tr("프로젝트를 불러오지 못했어요.", "Could not open the project."), "error", 4000);
        return;
      }
      const { audioBufferFromPcm } = await import("../audio/buffer-utils");
      const buffer = audioBufferFromPcm(record.pcm[0], record.sampleRate);
      store.installMainClip({
        buffer,
        source: record.originalSource === "mic" ? "mic" : "file",
        name: record.originalName,
        warnings: [],
      });
      if (record.resultParams) {
        const { applyParams } = await import("../audio/effects");
        const rendered = await applyParams(buffer, record.resultParams, 44100, {
          autoLevel: store.settings.autoLevel,
          stereo: store.settings.stereo,
        });
        store.clip.result = rendered;
        store.clip.resultParams = cloneParams(record.resultParams);
        store.clip.presetId = record.presetId && isPresetId(record.presetId) ? record.presetId : null;
        store.clip.customParams = store.clip.presetId ? null : cloneParams(record.resultParams);
      }
      showToast(tr(`‘${record.name}’ 프로젝트를 열었어요.`, `Opened “${record.name}”.`), "success", 3200);
      navigate("#/result");
    } catch {
      showToast(tr("프로젝트를 여는 중 문제가 생겼어요.", "Something went wrong while opening the project."), "error", 4200);
    } finally {
      loadingProjectId = null;
      if (!destroyed) await refreshProjects();
    }
  };

  if (projectList) {
    projectSaveBtn?.addEventListener("click", () => void saveCurrentProject());
    projectList.addEventListener("click", (event) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-project-load], [data-project-delete]");
      if (!target) return;
      const loadId = target.dataset.projectLoad;
      if (loadId) {
        void openProject(loadId);
        return;
      }
      const deleteId = target.dataset.projectDelete;
      if (deleteId) {
        void (async () => {
          const { deleteProject } = await import("../storage/projects");
          await deleteProject(deleteId);
          if (!destroyed) {
            showToast(tr("프로젝트를 삭제했어요.", "Project deleted."), "success", 2600);
            await refreshProjects();
          }
        })();
      }
    });
    projectClearBtn?.addEventListener("click", () => {
      void (async () => {
        const ok = await confirmAction({
          title: tr("저장한 프로젝트를 모두 삭제할까요?", "Delete all saved projects?"),
          message: tr("이 브라우저에 저장한 프로젝트와 원본 목소리가 모두 사라져요. 되돌릴 수 없어요.", "All projects and original voices saved in this browser will be deleted. This cannot be undone."),
          confirmLabel: tr("모두 삭제", "Delete all"),
          cancelLabel: tr("취소", "Cancel"),
          tone: "danger",
        });
        if (!ok) return;
        const { clearProjects } = await import("../storage/projects");
        await clearProjects();
        if (!destroyed) {
          showToast(tr("저장한 프로젝트를 모두 삭제했어요.", "All saved projects deleted."), "success", 3000);
          await refreshProjects();
        }
      })();
    });
    void refreshProjects();
  }

  return {
    el,
    destroy() {
      destroyed = true;
      window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettings);
    },
  };
}
