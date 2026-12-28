import { navigate } from "../app/router";
import { store } from "../app/store";
import { downloadBlob } from "../audio/download";
import { formatFileStamp } from "../domain/format";
import {
  MISSIONS,
  getMission,
  missionGoal,
  missionLabLabel,
  missionQuestion,
  missionSteps,
  missionTitle,
} from "../domain/missions";
import { getLanguage, tr } from "../i18n";
import { qs, qsa } from "./dom";
import { icon } from "./icons";
import { renderMissionNotePng } from "./mission-export";
import { showToast } from "./toast";
import type { View } from "./view";
import type { WaveformCardPalette } from "./waveform-export";

export function renderMissionsView(): View {
  const el = document.createElement("div");
  el.className = "view missions-view";
  const language = getLanguage();
  const en = language === "en";
  const draft = store.missionDraft;
  if (!MISSIONS.some((mission) => mission.id === draft.missionId)) {
    draft.missionId = MISSIONS[0].id;
  }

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

      <div class="mission-layout">
        <div class="mission-list">
          ${MISSIONS.map(
            (mission, index) => `
            <article class="panel mission-card" data-mission="${mission.id}">
              <div class="mission-card__top">
                <span class="mission-card__num">MISSION ${String(index + 1).padStart(2, "0")}</span>
                <span class="mission-card__tag">${tr("관찰 미션", "Observe")}</span>
              </div>
              <h2 class="mission-card__title">${missionTitle(mission, language)}</h2>
              <p class="mission-card__goal">${missionGoal(mission, language)}</p>
              <ol class="mission-steps">
                ${missionSteps(mission, language).map((step) => `<li>${step}</li>`).join("")}
              </ol>
              <p class="mission-question"><span>${icon("lightbulb", 16)} ${tr("관찰 질문", "Focus question")}</span>${missionQuestion(mission, language)}</p>
              <button type="button" class="btn btn--secondary btn--small mission-lab-btn" data-mission-lab="${mission.id}">
                ${icon("flask", 16)} ${missionLabLabel(mission, language)}
              </button>
            </article>`,
          ).join("")}
        </div>

        <aside class="panel mission-note-panel" aria-labelledby="mission-note-title">
          <header class="panel-head panel-head--stack">
            <div>
              <p class="eyebrow">INQUIRY NOTE</p>
              <h2 id="mission-note-title" class="panel-title">${icon("book", 18)} ${tr("관찰 노트", "Observation note")}</h2>
            </div>
            <p class="share-note">${tr("메모리에만 임시로 남아요 · 새로고침하면 사라져요", "Memory only · disappears on refresh")}</p>
          </header>
          <label class="note-field" for="mission-note-select">
            <span>${tr("미션 선택", "Mission")}</span>
            <select id="mission-note-select" class="select-input">
              ${MISSIONS.map((mission) => `<option value="${mission.id}">${missionTitle(mission, language)}</option>`).join("")}
            </select>
          </label>
          <label class="note-field" for="note-observed">
            <span>${tr("관찰한 것", "What I observed")}</span>
            <textarea id="note-observed" class="note-textarea" rows="3" placeholder="${tr("파형의 길이·높이, 들리는 느낌을 적어 보세요.", "Describe the waveform's length and height, and how it sounds.")}"></textarea>
          </label>
          <label class="note-field" for="note-numbers">
            <span>${tr("숫자로 비교", "Numbers to compare")}</span>
            <textarea id="note-numbers" class="note-textarea" rows="2" placeholder="${tr("예: 원본 5.2초 → 다람쥐 3.1초", "e.g. original 5.2s → Chipmunk 3.1s")}"></textarea>
          </label>
          <label class="note-field" for="note-learned">
            <span>${tr("새로 알게 된 점", "What I learned")}</span>
            <textarea id="note-learned" class="note-textarea" rows="3" placeholder="${tr("한 문장으로 정리해 보세요.", "Summarize it in one sentence.")}"></textarea>
          </label>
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

  select.value = draft.missionId;
  observed.value = draft.observed;
  numbers.value = draft.numbers;
  learned.value = draft.learned;

  const announce = (message: string): void => {
    live.textContent = "";
    window.setTimeout(() => {
      live.textContent = message;
    }, 30);
  };

  const recentNotes = (): { mission: ReturnType<typeof getMission>; entries: Array<{ label: string; value: string }> } => {
    const mission = getMission(select.value);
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

    const foot = document.createElement("footer");
    foot.textContent = en
      ? "Clips and notes stay in memory only · voice-lab"
      : "클립과 노트는 메모리에만 있어요 · voice-lab";

    printSheet.append(head, title, goal, stepTitle, steps, questionTitle, question, notesTitle, noteGrid, foot);
  };

  select.addEventListener("change", () => {
    store.missionDraft.missionId = select.value;
    updatePrintSheet();
    announce(`${missionTitle(getMission(select.value), language)} ${tr("미션을 골랐어요.", "selected.")}`);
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
    updatePrintSheet();
    announce(tr("관찰 노트를 비웠어요.", "Observation note cleared."));
  });

  qsa<HTMLButtonElement>(el, "[data-mission-lab]").forEach((button) => {
    button.addEventListener("click", () => {
      const mission = getMission(button.dataset.missionLab as string);
      store.updateLabDraft({ ...mission.labParams });
      store.rememberLabDraft();
      store.missionDraft.missionId = mission.id;
      store.labBanner = {
        tone: "info",
        message: en
          ? `Loaded the starting recipe for “${mission.titleEn}”. Adjust it or apply it to your voice.`
          : `‘${mission.title}’ 미션의 시작 설정을 불러왔어요. 슬라이더를 더 조절하거나 목소리에 적용해 보세요.`,
      };
      navigate("#/lab");
    });
  });

  updatePrintSheet();

  return { el, destroy() {} };
}
