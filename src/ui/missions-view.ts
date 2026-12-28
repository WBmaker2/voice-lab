import { navigate, currentHash } from "../app/router";
import { store } from "../app/store";
import { downloadBlob } from "../audio/download";
import {
  buildCustomMission,
  decodeCustomMission,
  encodeCustomMission,
  missionShareHash,
  readMissionCodeFromHash,
  CUSTOM_MISSION_LIMITS,
} from "../domain/custom-mission";
import { formatDuration, formatFileStamp } from "../domain/format";
import { activeRmsDb } from "../domain/loudness";
import {
  MISSIONS,
  missionGoal,
  missionLabLabel,
  missionQuestion,
  missionSteps,
  missionTitle,
  type Mission,
} from "../domain/missions";
import { computePeaks, peakOf } from "../domain/peaks";
import { monoPcmFromBuffer, estimatePitchTrack } from "../domain/pitch";
import { summarizePrediction } from "../domain/prediction";
import { CORE_PRESETS, EXTRA_PRESETS, getPreset, presetLabel } from "../domain/presets";
import {
  SELF_ASSESSMENT_CHECKS,
  SELF_ASSESSMENT_LEVELS,
  SENTENCE_HOW_OPTIONS,
  SENTENCE_RESULT_OPTIONS,
  SENTENCE_WHAT_OPTIONS,
  composeSentence,
  suggestSentenceParts,
  summarizeSelfAssessment,
  type SentencePart,
} from "../domain/sentence";
import type { EffectParams } from "../domain/types";
import { getLanguage, tr } from "../i18n";
import { copyText, escapeHtml, qs, qsa } from "./dom";
import { icon } from "./icons";
import { renderMissionNotePng, type MissionWaveformLane } from "./mission-export";
import { drawQrToCanvas } from "./qr-code";
import { showToast } from "./toast";
import type { View } from "./view";
import type { WaveformCardPalette } from "./waveform-export";

type Peaks = { min: Float32Array; max: Float32Array };

function waveSvg(peaks: Peaks, className: string): string {
  const count = peaks.min.length;
  const width = 300;
  const height = 40;
  const mid = height / 2;
  const step = width / count;
  const rects: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const top = mid + peaks.min[i] * (mid - 2);
    const bottom = mid + peaks.max[i] * (mid - 2);
    const h = Math.max(1.2, bottom - top);
    rects.push(
      `<rect x="${(i * step + step * 0.12).toFixed(2)}" y="${top.toFixed(2)}" width="${Math.max(0.8, step * 0.76).toFixed(2)}" height="${h.toFixed(2)}" rx="0.6"/>`,
    );
  }
  return `<svg class="print-wave ${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${rects.join("")}</svg>`;
}

function selectOptions(options: SentencePart[], language: "ko" | "en", selected: string): string {
  return options
    .map(
      (option) =>
        `<option value="${option.id}"${option.id === selected ? " selected" : ""}>${escapeHtml(language === "en" ? option.en : option.ko)}</option>`,
    )
    .join("");
}

function formatDb(db: number): string {
  return Number.isFinite(db) ? `${db.toFixed(1)} dBFS` : tr("무음", "silence");
}

export function renderMissionsView(): View {
  const el = document.createElement("div");
  el.className = "view missions-view";
  const language = getLanguage();
  const en = language === "en";
  const draft = store.missionDraft;
  let destroyed = false;

  const hashCode = readMissionCodeFromHash(currentHash());
  const rawCode = hashCode ?? store.customMissionCode;
  const decodedInput = decodeCustomMission(rawCode);
  const invalidCustomCode = Boolean(hashCode) && !decodedInput;
  if (hashCode && decodedInput) store.customMissionCode = hashCode;
  const customMission: Mission | null = decodedInput ? buildCustomMission(decodedInput) : null;
  const allMissions: Mission[] = customMission ? [customMission, ...MISSIONS] : [...MISSIONS];

  if (customMission) draft.missionId = "custom";
  else if (draft.missionId === "custom" || !allMissions.some((mission) => mission.id === draft.missionId)) {
    draft.missionId = allMissions[0].id;
  }
  const findMission = (id: string): Mission => allMissions.find((mission) => mission.id === id) ?? allMissions[0];

  const currentParams = (): EffectParams =>
    store.clip.resultParams ??
    (store.clip.presetId ? getPreset(store.clip.presetId).params : null) ??
    store.labDraft;
  const suggested = suggestSentenceParts(currentParams());
  let sentenceParts = { ...suggested };

  const presetOptions = (presets: typeof CORE_PRESETS): string =>
    presets
      .map(
        (preset) =>
          `<option value="${preset.id}">${escapeHtml(presetLabel(preset, getLanguage()))} — ${escapeHtml(preset.description)}</option>`,
      )
      .join("");

  const selfChecks = [0, 1, 2]
    .map(
      (index) =>
        `<label class="self-check"><input type="checkbox" data-self-check="${index}" /> <span>${escapeHtml(en ? SELF_ASSESSMENT_CHECKS[index].en : SELF_ASSESSMENT_CHECKS[index].ko)}</span></label>`,
    )
    .join("");

  el.innerHTML = `
    <div class="page-top no-print">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} ${tr("홈으로", "Home")}</a>
      <span class="step-tag">INQUIRY MISSIONS</span>
    </div>

    <div class="no-print">
      <header class="page-head">
        <p class="eyebrow">${tr("탐구 미션", "INQUIRY MISSIONS")}</p>
        <h1>${tr("손으로 바꾸고, 눈으로 관찰해요", "Change it by hand, observe it with your eyes")}</h1>
        <p>${tr(
          "미션을 하나 골라 실험실에서 직접 바꿔 보고, 관찰한 내용을 노트에 적어 보세요. 노트는 PNG 카드나 A4 인쇄물로 남길 수 있어요. 적은 내용은 이 브라우저 메모리에만 임시로 남고 새로고침하면 사라져요.",
          "Pick a mission, try it in the Lab, and write down what you observe. Save your notes as a PNG card or print them on A4. Notes stay only in this browser's memory and disappear on refresh.",
        )}</p>
      </header>

      ${
        invalidCustomCode
          ? `<p class="notice notice--warn mission-link-warning" role="alert">${icon("alert", 17)} ${tr("미션 링크를 읽지 못했어요. 기본 미션으로 시작해요.", "Could not read the mission link. Starting with the built-in missions.")}</p>`
          : ""
      }

      <details class="panel mission-builder" id="mission-builder">
        <summary>
          <span class="mission-builder__title">${icon("lightbulb", 17)} ${tr("나만의 미션 만들기", "Build your own mission")} <small>${tr("링크·QR 공유", "share by link or QR")}</small></span>
          <span class="field-hint">${tr("제목·목표·질문과 시작 설정을 고르면 링크와 QR 코드가 만들어져요.", "Choose a title, goal, question and starting recipe to create a link and QR code.")}</span>
        </summary>
        <div class="mission-builder__body">
          <div class="builder-grid">
            <label class="note-field" for="builder-title">
              <span>${tr("미션 제목", "Mission title")} <small>${CUSTOM_MISSION_LIMITS.title}</small></span>
              <input type="text" id="builder-title" class="text-input" maxlength="${CUSTOM_MISSION_LIMITS.title}" autocomplete="off" placeholder="${tr("예: 우리 반 목소리 탐험", "e.g. Our class voice quest")}" />
            </label>
            <label class="note-field" for="builder-preset">
              <span>${tr("실험실 시작 설정", "Starting Lab recipe")}</span>
              <select id="builder-preset" class="select-input">
                <optgroup label="${tr("기본 변신", "Core effects")}">${presetOptions(CORE_PRESETS)}</optgroup>
                <optgroup label="${tr("더 많은 변신", "More effects")}">${presetOptions(EXTRA_PRESETS)}</optgroup>
              </select>
            </label>
          </div>
          <label class="note-field" for="builder-goal">
            <span>${tr("미션 목표", "Mission goal")} <small>${CUSTOM_MISSION_LIMITS.goal}</small></span>
            <textarea id="builder-goal" class="note-textarea note-textarea--sm" rows="2" maxlength="${CUSTOM_MISSION_LIMITS.goal}" placeholder="${tr("이 미션에서 무엇을 관찰하고 비교할까요?", "What will students observe and compare?")}"></textarea>
          </label>
          <label class="note-field" for="builder-question">
            <span>${tr("관찰 질문", "Focus question")} <small>${CUSTOM_MISSION_LIMITS.question}</small></span>
            <input type="text" id="builder-question" class="text-input" maxlength="${CUSTOM_MISSION_LIMITS.question}" autocomplete="off" placeholder="${tr("예: 로봇 주파수를 바꾸면 떨림은 어떻게 변할까?", "e.g. How does changing robot frequency change the wobble?")}" />
          </label>
          <div class="builder-actions">
            <button type="button" class="btn btn--secondary btn--small" id="builder-generate">${icon("link", 16)} ${tr("미션 링크 만들기", "Create mission link")}</button>
          </div>
          <div class="builder-result" id="builder-result" hidden>
            <label class="visually-hidden" for="builder-url">${tr("미션 링크", "Mission link")}</label>
            <input type="text" id="builder-url" class="share-url" readonly spellcheck="false" />
            <div class="builder-result__row">
              <button type="button" class="btn btn--secondary btn--small" id="builder-copy">${icon("copy", 16)} ${tr("링크 복사", "Copy link")}</button>
              <button type="button" class="btn btn--primary btn--small" id="builder-apply">${icon("arrow-right", 16)} ${tr("이 미션 열기", "Open this mission")}</button>
              <span class="builder-qr-wrap">
                <canvas id="builder-qr" class="qr-canvas" width="240" height="240" role="img" aria-label="${tr("미션 링크 QR 코드", "Mission link QR code")}"></canvas>
              </span>
            </div>
            <p class="field-hint">${tr("QR 코드를 인쇄하거나 화면에 띄워 학생이 바로 열 수 있어요. 링크에는 미션 글자만 담기고 목소리는 들어가지 않아요.", "Print the QR code or show it on screen so students can open the mission. The link carries only mission text, never a voice.")}</p>
          </div>
        </div>
      </details>

      <div class="mission-layout">
        <div class="mission-list">
          ${allMissions
            .map(
              (mission, index) => `
            <article class="panel mission-card${mission.id === "custom" ? " mission-card--custom" : ""}" data-mission="${mission.id}">
              <div class="mission-card__top">
                <span class="mission-card__num">${mission.id === "custom" ? "CUSTOM MISSION" : `MISSION ${String(index + 1).padStart(2, "0")}`}</span>
                <span class="mission-card__meta">
                  <span class="mission-card__tag">${mission.id === "custom" ? tr("커스텀 미션", "Custom") : tr("관찰 미션", "Observe")}</span>
                  ${mission.id === "custom" ? `<button type="button" class="btn btn--ghost btn--tiny" data-mission-close-custom>${tr("커스텀 닫기", "Close custom")}</button>` : ""}
                </span>
              </div>
              <h2 class="mission-card__title">${escapeHtml(missionTitle(mission, language))}</h2>
              <p class="mission-card__goal">${escapeHtml(missionGoal(mission, language))}</p>
              <ol class="mission-steps">
                ${missionSteps(mission, language).map((step) => `<li>${escapeHtml(step)}</li>`).join("")}
              </ol>
              <p class="mission-question"><span>${icon("lightbulb", 16)} ${tr("관찰 질문", "Focus question")}</span>${escapeHtml(missionQuestion(mission, language))}</p>
              <button type="button" class="btn btn--secondary btn--small mission-lab-btn" data-mission-lab="${escapeHtml(mission.id)}">
                ${icon("flask", 16)} ${escapeHtml(missionLabLabel(mission, language))}
              </button>
            </article>`,
            )
            .join("")}
        </div>

        <aside class="panel mission-note-panel" aria-labelledby="mission-note-title">
          <header class="panel-head panel-head--stack">
            <div>
              <p class="eyebrow">INQUIRY NOTE</p>
              <h2 id="mission-note-title" class="panel-title">${icon("book", 18)} ${tr("관찰 노트", "Observation note")}</h2>
            </div>
            <p class="share-note">${tr("메모리에만 임시로 남아요 · 새로고침하면 사라져요", "Memory only · disappears on refresh")}</p>
          </header>
          <p class="note-prediction" id="note-prediction" hidden></p>
          <label class="note-field" for="mission-note-select">
            <span>${tr("미션 선택", "Mission")}</span>
            <select id="mission-note-select" class="select-input">
              ${allMissions.map((mission) => `<option value="${escapeHtml(mission.id)}">${escapeHtml(missionTitle(mission, language))}</option>`).join("")}
            </select>
          </label>
          <label class="note-field" for="note-observed">
            <span>${tr("관찰한 것", "What I observed")}</span>
            <textarea id="note-observed" class="note-textarea" rows="3" placeholder="${tr("파형의 길이·높이, 들리는 느낌을 적어 보세요.", "Describe the waveform's length and height, and how it sounds.")}"></textarea>
          </label>
          <label class="note-field" for="note-numbers">
            <span>${tr("숫자로 비교", "Numbers to compare")}</span>
            <textarea id="note-numbers" class="note-textarea" rows="3" placeholder="${tr("예: 원본 2.5초 → 다람쥐 1.5초", "e.g. original 2.5s → Chipmunk 1.5s")}"></textarea>
          </label>
          <div class="note-insert-row">
            <button type="button" class="btn btn--secondary btn--small" id="note-insert-measurement">${icon("wave", 15)} ${tr("측정값 넣기", "Insert measurements")}</button>
            <span class="field-hint">${tr("현재 목소리와 변신 결과의 길이·음량·피크·평균 높이를 넣어요.", "Adds length, loudness, peak and average pitch of the current voice and result.")}</span>
          </div>
          <label class="note-field" for="note-learned">
            <span>${tr("새로 알게 된 점", "What I learned")}</span>
            <textarea id="note-learned" class="note-textarea" rows="3" placeholder="${tr("한 문장으로 정리해 보세요.", "Summarize it in one sentence.")}"></textarea>
          </label>

          <details class="sentence-builder" id="sentence-builder">
            <summary>${icon("lightbulb", 16)} ${tr("설명 문장 만들기", "Build an explanation sentence")}</summary>
            <div class="sentence-grid">
              <label class="note-field" for="sentence-what">
                <span>${tr("무엇을", "What")}</span>
                <select id="sentence-what" class="select-input">${selectOptions(SENTENCE_WHAT_OPTIONS, language, sentenceParts.what)}</select>
              </label>
              <label class="note-field" for="sentence-how">
                <span>${tr("어떻게", "How")}</span>
                <select id="sentence-how" class="select-input">${selectOptions(SENTENCE_HOW_OPTIONS, language, sentenceParts.how)}</select>
              </label>
              <label class="note-field" for="sentence-result">
                <span>${tr("어떻게 됐나", "Result")}</span>
                <select id="sentence-result" class="select-input">${selectOptions(SENTENCE_RESULT_OPTIONS, language, sentenceParts.result)}</select>
              </label>
            </div>
            <p class="sentence-preview" id="sentence-preview" aria-live="polite"></p>
            <button type="button" class="btn btn--secondary btn--small" id="sentence-insert">${icon("arrow-right", 15)} ${tr("노트에 넣기", "Add to note")}</button>
          </details>

          <details class="self-assessment" id="self-assessment">
            <summary>${icon("check", 16)} ${tr("스스로 평가해 보기", "Self-assessment")}</summary>
            <div class="self-checks">${selfChecks}</div>
            <label class="note-field" for="self-level">
              <span>${tr("내 설명은 어느 수준인가요?", "How would you rate your explanation?")}</span>
              <select id="self-level" class="select-input">
                <option value="">${tr("고르세요", "Choose")}</option>
                ${SELF_ASSESSMENT_LEVELS.map((level) => `<option value="${level.id}">${escapeHtml(en ? level.en : level.ko)}</option>`).join("")}
              </select>
            </label>
            <p class="self-summary" id="self-summary" hidden></p>
          </details>

          <div class="mission-note-actions">
            <button type="button" class="btn btn--primary btn--small" id="note-png">${icon("image", 16)} ${tr("노트 PNG 저장", "Save note PNG")}</button>
            <button type="button" class="btn btn--secondary btn--small" id="note-print">${icon("print", 16)} ${tr("A4로 인쇄", "Print on A4")}</button>
            <button type="button" class="btn btn--ghost btn--small" id="note-clear">${icon("reset", 16)} ${tr("노트 비우기", "Clear note")}</button>
          </div>
          <p class="field-hint">${tr(
            "노트에는 이름·학교·연락처 같은 개인정보를 적지 않아도 돼요. PNG·인쇄는 누를 때만 만들어져요.",
            "You never need to write personal details. PNG and print output are created only when you press the button.",
          )}</p>
        </aside>
      </div>
    </div>

    <article class="print-sheet mission-print" id="mission-print" aria-label="${tr("탐구 노트 인쇄본", "Printable inquiry note")}"></article>
    <p class="visually-hidden" id="mission-live" role="status" aria-live="polite" aria-atomic="true"></p>
  `;

  const select = qs<HTMLSelectElement>(el, "#mission-note-select");
  const observed = qs<HTMLTextAreaElement>(el, "#note-observed");
  const numbers = qs<HTMLTextAreaElement>(el, "#note-numbers");
  const learned = qs<HTMLTextAreaElement>(el, "#note-learned");
  const printSheet = qs<HTMLElement>(el, "#mission-print");
  const live = qs<HTMLElement>(el, "#mission-live");
  const predictionEl = qs<HTMLElement>(el, "#note-prediction");
  const selfLevel = qs<HTMLSelectElement>(el, "#self-level");
  const selfSummary = qs<HTMLElement>(el, "#self-summary");
  const selfCheckInputs = qsa<HTMLInputElement>(el, "[data-self-check]");
  const sentenceWhat = qs<HTMLSelectElement>(el, "#sentence-what");
  const sentenceHow = qs<HTMLSelectElement>(el, "#sentence-how");
  const sentenceResult = qs<HTMLSelectElement>(el, "#sentence-result");
  const sentencePreview = qs<HTMLElement>(el, "#sentence-preview");
  const measurementBtn = qs<HTMLButtonElement>(el, "#note-insert-measurement");

  select.value = draft.missionId;
  observed.value = draft.observed;
  numbers.value = draft.numbers;
  learned.value = draft.learned;
  selfLevel.value = draft.selfLevel || "";
  selfCheckInputs.forEach((input, index) => {
    input.checked = Boolean(draft.selfChecks[index]);
  });
  measurementBtn.disabled = !store.clip.original;

  // Pre-fill the builder when a custom mission link is open.
  if (decodedInput) {
    qs<HTMLInputElement>(el, "#builder-title").value = decodedInput.title;
    qs<HTMLTextAreaElement>(el, "#builder-goal").value = decodedInput.goal;
    qs<HTMLInputElement>(el, "#builder-question").value = decodedInput.question;
    qs<HTMLSelectElement>(el, "#builder-preset").value = decodedInput.presetId;
  }

  const announce = (message: string): void => {
    live.textContent = "";
    window.setTimeout(() => {
      if (!destroyed) live.textContent = message;
    }, 30);
  };

  const currentResultLabel = (): string => {
    if (store.clip.result) {
      if (store.clip.presetId) return presetLabel(getPreset(store.clip.presetId), language);
      return tr("실험실 설정", "Lab recipe");
    }
    return "";
  };

  const buildWaveforms = (): { original: MissionWaveformLane; result: MissionWaveformLane | null } | null => {
    const clip = store.clip;
    if (!clip.original) return null;
    const original: MissionWaveformLane = {
      peaks: computePeaks(clip.original, 96),
      label: tr("원본", "Original"),
      durationLabel: formatDuration(clip.original.duration),
    };
    const result: MissionWaveformLane | null = clip.result
      ? {
          peaks: computePeaks(clip.result, 96),
          label: currentResultLabel(),
          durationLabel: formatDuration(clip.result.duration),
        }
      : null;
    return { original, result };
  };

  const predictionText = (): string => (store.prediction ? summarizePrediction(store.prediction, language) : "");
  const selfText = (): string => summarizeSelfAssessment(draft.selfLevel, draft.selfChecks, language);

  const renderPredictionNote = (): void => {
    const summary = predictionText();
    if (!summary) {
      predictionEl.hidden = true;
      predictionEl.textContent = "";
      return;
    }
    predictionEl.hidden = false;
    predictionEl.textContent = summary;
  };

  const updateSelfSummary = (): void => {
    const summary = selfText();
    selfSummary.hidden = !summary;
    selfSummary.textContent = summary;
  };

  const updateSentencePreview = (): void => {
    sentenceParts = { what: sentenceWhat.value, how: sentenceHow.value, result: sentenceResult.value };
    sentencePreview.textContent = composeSentence(sentenceParts, language);
  };

  const qrDataUrl = (text: string): string | null => {
    try {
      const temp = document.createElement("canvas");
      if (!drawQrToCanvas(temp, text, { pixelSize: 360 })) return null;
      return temp.toDataURL("image/png");
    } catch {
      return null;
    }
  };
  const customQrData = customMission
    ? qrDataUrl(`${window.location.origin}${window.location.pathname}${currentHash()}`)
    : null;

  const recentNotes = (): { mission: Mission; entries: Array<{ label: string; value: string }> } => {
    const mission = findMission(select.value);
    return {
      mission,
      entries: [
        { label: en ? "What I observed" : "관찰한 것", value: observed.value.trim() },
        { label: en ? "Numbers to compare" : "숫자로 비교", value: numbers.value.trim() },
        { label: en ? "What I learned" : "새로 알게 된 점", value: learned.value.trim() },
      ],
    };
  };

  const updatePrintSheet = (): void => {
    const { mission, entries } = recentNotes();
    printSheet.replaceChildren();
    const head = document.createElement("header");
    head.className = "mission-print__head";
    const brand = document.createElement("strong");
    brand.textContent = en ? "VOICE LAB · Sound Inquiry Note" : "목소리 변신 연구소 · 소리 탐구 노트";
    const date = document.createElement("span");
    date.textContent = new Date().toLocaleDateString(en ? "en-US" : "ko-KR");
    head.append(brand, date);

    const title = document.createElement("h1");
    title.textContent = missionTitle(mission, language);
    const goal = document.createElement("p");
    goal.className = "mission-print__goal";
    goal.textContent = missionGoal(mission, language);

    const topRow = document.createElement("div");
    topRow.className = "mission-print__top";
    const intro = document.createElement("div");
    intro.append(title, goal);
    topRow.append(intro);
    if (customQrData) {
      const qr = document.createElement("figure");
      qr.className = "mission-print__qr";
      const img = document.createElement("img");
      img.src = customQrData;
      img.alt = en ? "QR code for this custom mission" : "이 커스텀 미션의 QR 코드";
      const caption = document.createElement("figcaption");
      caption.textContent = en ? "Scan to open" : "스캔해서 열기";
      qr.append(img, caption);
      topRow.append(qr);
    }

    const waves = buildWaveforms();
    let waveBlock: HTMLElement | null = null;
    if (waves) {
      waveBlock = document.createElement("div");
      waveBlock.className = "mission-print__wave";
      const rows: Array<[MissionWaveformLane | null, string]> = [
        [waves.original, "original"],
        [waves.result, "result"],
      ];
      for (const [lane, cls] of rows) {
        const row = document.createElement("div");
        row.className = "mission-print__wave-row";
        const label = document.createElement("span");
        label.textContent = lane ? `${lane.label} ${lane.durationLabel}` : en ? "Not transformed yet" : "아직 변신 전";
        const chart = document.createElement("div");
        chart.className = "mission-print__wave-chart";
        if (lane) {
          chart.innerHTML = waveSvg(lane.peaks, `print-wave--${cls}`);
        } else {
          chart.textContent = "—";
        }
        row.append(label, chart);
        waveBlock.append(row);
      }
    }

    const stepTitle = document.createElement("h2");
    stepTitle.textContent = en ? "Steps" : "실험 순서";
    const steps = document.createElement("ol");
    for (const step of missionSteps(mission, language)) {
      const li = document.createElement("li");
      li.textContent = step;
      steps.append(li);
    }

    const questionTitle = document.createElement("h2");
    questionTitle.textContent = en ? "Focus question" : "관찰 질문";
    const question = document.createElement("p");
    question.className = "mission-print__question";
    question.textContent = missionQuestion(mission, language);

    const notesTitle = document.createElement("h2");
    notesTitle.textContent = en ? "My observations" : "나의 관찰 기록";
    const noteGrid = document.createElement("div");
    noteGrid.className = "mission-print__notes";
    for (const entry of entries) {
      const block = document.createElement("section");
      const heading = document.createElement("h3");
      heading.textContent = entry.label;
      const body = document.createElement("p");
      body.textContent = entry.value || (en ? "(write your observation)" : "(관찰한 내용을 적어 보세요)");
      block.append(heading, body);
      noteGrid.append(block);
    }

    const extras: string[] = [];
    const pred = predictionText();
    if (pred) extras.push(pred);
    const self = selfText();
    if (self) extras.push(self);
    let extrasBlock: HTMLElement | null = null;
    if (extras.length > 0) {
      extrasBlock = document.createElement("div");
      extrasBlock.className = "mission-print__extras";
      for (const line of extras) {
        const p = document.createElement("p");
        p.textContent = line;
        extrasBlock.append(p);
      }
    }

    const foot = document.createElement("footer");
    foot.textContent = en
      ? "Clips and notes stay in memory only · voice-lab"
      : "클립과 노트는 메모리에만 있어요 · voice-lab";

    printSheet.append(head, topRow);
    if (waveBlock) printSheet.append(waveBlock);
    printSheet.append(stepTitle, steps, questionTitle, question, notesTitle, noteGrid);
    if (extrasBlock) printSheet.append(extrasBlock);
    printSheet.append(foot);
  };

  renderPredictionNote();
  updateSelfSummary();
  updateSentencePreview();

  select.addEventListener("change", () => {
    store.missionDraft.missionId = select.value;
    updatePrintSheet();
    announce(`${missionTitle(findMission(select.value), language)} ${tr("미션을 골랐어요.", "selected.")}`);
  });
  observed.addEventListener("input", () => {
    store.missionDraft.observed = observed.value;
    updatePrintSheet();
  });
  numbers.addEventListener("input", () => {
    store.missionDraft.numbers = numbers.value;
    updatePrintSheet();
  });
  learned.addEventListener("input", () => {
    store.missionDraft.learned = learned.value;
    updatePrintSheet();
  });
  selfCheckInputs.forEach((input, index) => {
    input.addEventListener("change", () => {
      draft.selfChecks[index] = input.checked;
      updateSelfSummary();
      updatePrintSheet();
    });
  });
  selfLevel.addEventListener("change", () => {
    draft.selfLevel = selfLevel.value as typeof draft.selfLevel;
    updateSelfSummary();
    updatePrintSheet();
  });
  for (const control of [sentenceWhat, sentenceHow, sentenceResult]) {
    control.addEventListener("change", updateSentencePreview);
  }
  qs<HTMLButtonElement>(el, "#sentence-insert").addEventListener("click", () => {
    const sentence = composeSentence(sentenceParts, language);
    learned.value = learned.value.trim() ? `${learned.value.trim()}\n${sentence}` : sentence;
    store.missionDraft.learned = learned.value;
    updatePrintSheet();
    announce(tr("설명 문장을 노트에 넣었어요.", "Sentence added to the note."));
    showToast(tr("설명 문장을 노트에 넣었어요.", "Sentence added to the note."), "success", 2800);
  });

  measurementBtn.addEventListener("click", () => {
    const clip = store.clip;
    if (!clip.original) return;
    const lines: string[] = [];
    const describeBuffer = (buffer: AudioBuffer, label: string): string => {
      const rms = activeRmsDb(buffer);
      const peak = 20 * Math.log10(Math.max(peakOf(buffer), 1e-6));
      const pitch = estimatePitchTrack(monoPcmFromBuffer(buffer), buffer.sampleRate, { frames: 32 }).medianHz;
      const pitchText =
        pitch > 0 ? ` · ${tr("평균 높이", "average pitch")} ${Math.round(pitch)}Hz` : "";
      return `${label} ${formatDuration(buffer.duration)} · ${tr("활성 음량", "active loudness")} ${formatDb(rms)} · ${tr("피크", "peak")} ${formatDb(peak)}${pitchText}`;
    };
    lines.push(describeBuffer(clip.original, tr("원본", "Original")));
    if (clip.result) lines.push(describeBuffer(clip.result, currentResultLabel()));
    const text = lines.join("\n");
    numbers.value = numbers.value.trim() ? `${numbers.value.trim()}\n${text}` : text;
    store.missionDraft.numbers = numbers.value;
    updatePrintSheet();
    announce(tr("측정값을 숫자 칸에 넣었어요.", "Measurements added to the numbers field."));
    showToast(tr("측정값을 숫자 칸에 넣었어요.", "Measurements added to the numbers field."), "success", 3000);
  });

  qs<HTMLButtonElement>(el, "#note-png").addEventListener("click", () => {
    void (async () => {
      const { mission, entries } = recentNotes();
      const rootStyle = getComputedStyle(document.documentElement);
      const read = (name: string, fallback: string): string => rootStyle.getPropertyValue(name).trim() || fallback;
      const palette: WaveformCardPalette = {
        accent: read("--accent", "#3cf2c6"),
        bg: read("--bg", "#07101c"),
        panel: read("--panel", "#0d1a2b"),
        ink: read("--ink", "#e9f4f1"),
        muted: read("--muted", "#9db3bc"),
        line: read("--line", "rgba(140,180,190,.24)"),
        original: read("--wave-original", "#8da3ad"),
      };
      const blob = await renderMissionNotePng(
        {
          language,
          missionTitle: missionTitle(mission, language),
          missionGoal: missionGoal(mission, language),
          steps: missionSteps(mission, language),
          question: missionQuestion(mission, language),
          observed: entries[0].value,
          numbers: entries[1].value,
          learned: entries[2].value,
          prediction: predictionText(),
          selfAssessment: selfText(),
          waveforms: buildWaveforms(),
        },
        palette,
      );
      if (!blob) {
        showToast(tr("탐구 노트 이미지를 만들지 못했어요. 다시 시도해 주세요.", "Could not create the note image. Please try again."), "error", 5000);
        return;
      }
      const filename = `voice-lab_mission-note_${formatFileStamp()}.png`;
      downloadBlob(blob, filename);
      showToast(tr(`탐구 노트 PNG를 만들었어요: ${filename}`, `Inquiry note PNG created: ${filename}`), "success", 5000);
    })();
  });
  qs<HTMLButtonElement>(el, "#note-print").addEventListener("click", () => {
    updatePrintSheet();
    window.print();
  });
  qs<HTMLButtonElement>(el, "#note-clear").addEventListener("click", () => {
    observed.value = "";
    numbers.value = "";
    learned.value = "";
    store.missionDraft.observed = "";
    store.missionDraft.numbers = "";
    store.missionDraft.learned = "";
    draft.selfLevel = "";
    draft.selfChecks = [false, false, false];
    selfLevel.value = "";
    selfCheckInputs.forEach((input) => {
      input.checked = false;
    });
    updateSelfSummary();
    updatePrintSheet();
    announce(tr("관찰 노트를 비웠어요.", "Observation note cleared."));
  });

  // --- Custom mission builder -------------------------------------------
  const builderTitle = qs<HTMLInputElement>(el, "#builder-title");
  const builderGoal = qs<HTMLTextAreaElement>(el, "#builder-goal");
  const builderQuestion = qs<HTMLInputElement>(el, "#builder-question");
  const builderPreset = qs<HTMLSelectElement>(el, "#builder-preset");
  const builderResult = qs<HTMLElement>(el, "#builder-result");
  const builderUrl = qs<HTMLInputElement>(el, "#builder-url");
  const builderQr = qs<HTMLCanvasElement>(el, "#builder-qr");
  let generatedHash = "";
  let generatedCode = "";
  qs<HTMLButtonElement>(el, "#builder-generate").addEventListener("click", () => {
    const input = {
      title: builderTitle.value,
      goal: builderGoal.value,
      question: builderQuestion.value,
      presetId: builderPreset.value as Parameters<typeof encodeCustomMission>[0]["presetId"],
    };
    const code = encodeCustomMission(input);
    if (!code) {
      showToast(tr("제목·목표·관찰 질문을 모두 적어 주세요.", "Please fill in the title, goal and focus question."), "error", 3600);
      builderTitle.focus();
      return;
    }
    generatedCode = code;
    generatedHash = missionShareHash(code);
    const url = `${window.location.origin}${window.location.pathname}${generatedHash}`;
    builderUrl.value = url;
    builderResult.hidden = false;
    drawQrToCanvas(builderQr, url, { pixelSize: 480 });
    announce(tr("미션 링크와 QR 코드를 만들었어요.", "Mission link and QR code created."));
  });
  qs<HTMLButtonElement>(el, "#builder-copy").addEventListener("click", () => {
    void (async () => {
      const ok = await copyText(builderUrl.value);
      if (ok) {
        showToast(tr("미션 링크를 복사했어요.", "Mission link copied."), "success", 3200);
      } else {
        builderUrl.focus();
        builderUrl.select();
        showToast(tr("복사가 막혀 있어요. 선택된 링크를 길게 눌러 복사해 주세요.", "Copying is blocked. Press and hold the selected link to copy it."), "info", 3600);
      }
    })();
  });
  qs<HTMLButtonElement>(el, "#builder-apply").addEventListener("click", () => {
    if (!generatedHash || !generatedCode) return;
    store.customMissionCode = generatedCode;
    store.missionDraft.missionId = "custom";
    navigate(generatedHash);
  });
  el.querySelector<HTMLButtonElement>("[data-mission-close-custom]")?.addEventListener("click", () => {
    store.customMissionCode = null;
    store.missionDraft.missionId = MISSIONS[0].id;
    navigate("#/missions");
  });

  qsa<HTMLButtonElement>(el, "[data-mission-lab]").forEach((button) => {
    button.addEventListener("click", () => {
      const mission = findMission(button.dataset.missionLab as string);
      store.updateLabDraft({ ...mission.labParams });
      store.rememberLabDraft();
      store.missionDraft.missionId = mission.id;
      store.labBanner = {
        tone: "info",
        message: en
          ? `Loaded the starting recipe for “${missionTitle(mission, "en")}”. Adjust it or apply it to your voice.`
          : `‘${missionTitle(mission, "ko")}’ 미션의 시작 설정을 불러왔어요. 슬라이더를 더 조절하거나 목소리에 적용해 보세요.`,
      };
      navigate("#/lab");
    });
  });

  updatePrintSheet();

  return {
    el,
    destroy() {
      destroyed = true;
    },
  };
}
