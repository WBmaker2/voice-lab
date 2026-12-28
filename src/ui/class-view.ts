import { buildClassFlow, CLASS_DURATIONS, durationLabel, type ClassDuration } from "../domain/class-card";
import { CLASSROOM_ROLES, STATION_CARDS } from "../domain/classroom";
import { getPreset } from "../domain/presets";
import { getLanguage, tr } from "../i18n";
import { brandMark, icon } from "./icons";
import type { View } from "./view";

type SheetContent = {
  crumb: string;
  eyebrow: string;
  h1: string;
  lead: string;
  printBtn: string;
  rotationBtn: string;
  classroomBtn: string;
  missionsBtn: string;
  quizBtn: string;
  helpBtn: string;
  printHint: string;
  sheetKicker: string;
  sheetTitle: string;
  sheetBadge: string;
  goalsLabel: string;
  goals: string;
  curriculum: string;
  metaTarget: string;
  metaTargetValue: string;
  metaPrep: string;
  metaPrepValue: string;
  flowTitle: string;
  questionsTitle: string;
  questions: string[];
  misconTitle: string;
  miscon: Array<[string, string]>;
  notesTitle: string;
  notes: Array<[string, string]>;
  rubricTitle: string;
  rubric: Array<[string, string]>;
  footLeft: string;
  footRight: string;
  feedback: string;
};

function buildContent(duration: ClassDuration, sheetEn: boolean, appEn: boolean): SheetContent {
  const robot = getPreset("robot").params;
  const chip = getPreset("chipmunk").params;
  const appDur = appEn ? durationLabel(duration, "en") : durationLabel(duration, "ko");

  if (sheetEn) {
    const enContent: SheetContent = {
      crumb: appEn ? "Home" : "홈으로",
      eyebrow: appEn ? "Teacher lesson card" : "교사용 수업 카드",
      h1: `${appDur} ${appEn ? "of science with your voice" : "동안 목소리로 과학하기"}`,
      lead: appEn
        ? `A ready-to-use activity for science, music, drama or English. Print it and the whole ${duration}-minute flow, observation questions, misconceptions and rubric fit on one A4 page.`
        : `과학·음악·연극·영어 수업에 바로 쓰는 ${appDur} 활동이에요. 인쇄하면 수업 흐름·관찰 질문·오개념 점검·루브릭이 A4 한 장에 들어가요.`,
      printBtn: appEn ? `Print lesson card (1 A4 page)` : "수업 카드 인쇄 (A4 1장)",
      rotationBtn: appEn ? "Print group rotation worksheet (1 A4 page)" : "모둠 순환 활동지 인쇄 (A4 1장)",
      classroomBtn: appEn ? "Open classroom mode" : "수업 모드로 진행",
      missionsBtn: appEn ? "Inquiry missions" : "탐구 미션",
      quizBtn: appEn ? "Quiz preview" : "퀴즈 미리 보기",
      helpBtn: appEn ? "Sound principles" : "교사용 소리 원리",
      printHint: appEn
        ? "Turn off ‘Background graphics’ in the print dialog to save ink. The on-screen preview matches the A4 layout."
        : "인쇄 대화상자에서 ‘배경 그래픽’을 끄면 잉크를 아낄 수 있어요. 화면의 종이 미리보기는 실제 A4 배치와 비슷해요.",
      sheetKicker: "INQUIRY TOPIC",
      sheetTitle: "My voice changed! — Exploring pitch, length and resonance",
      sheetBadge: `${duration}-MINUTE LESSON CARD`,
      goalsLabel: "Goals",
      goals:
        "① Explain that changing playback rate changes both pitch and length. ② Observe how filters, amplitude modulation and echo reshape a waveform. ③ Build a safe, respectful habit of handling voices.",
      curriculum:
        "Curriculum links: elementary science (properties of sound) · middle-school science (waves) · music (timbre) · drama & English (expression and delivery).",
      metaTarget: "Target",
      metaTargetValue: "Grades 4–10 · science, music, drama, English",
      metaPrep: "Prep",
      metaPrepValue: "Tablet / laptop, earphones (optional)",
      flowTitle: `${duration}-minute lesson flow`,
      questionsTitle: "Observation questions",
      questions: [
        "When you change rate/pitch, how do the waveform length and the perceived pitch each change?",
        `In Robot, what pattern does the waveform amplitude follow? How many times per second does ${robot.robotHz} Hz wobble?`,
        "When echo time gets longer, what happens to the right end of the waveform? Why does 0% echo mix remove the tail?",
        "If a friend opens the same share link and applies it to their own voice, why does it sound different?",
      ],
      misconTitle: "Misconception checks",
      miscon: [
        ["“Faster playback only raises pitch.”", `No — length also shrinks to about 1 ÷ ${chip.rate.toFixed(2)}.`],
        ["“Echo creates a new sound.”", "No — the same sound returns later and overlaps."],
        ["“A filter deletes everything.”", "No — it only reduces some frequency bands."],
      ],
      notesTitle: "Teacher notes",
      notes: [
        ["Preparation", "Use a recent Chrome, Edge, Safari or Firefox. Microphones need HTTPS. If permission is denied or no microphone exists, file import enables the same activity."],
        ["Privacy", "No accounts, no sign-up, no uploads. Refreshing clears clips; only downloaded WAV/PNG files remain on the device."],
        ["Assessment tip", `Challenge “only pitch changes” by pointing at waveform width. Ask students to justify with length ratios (e.g. ×${chip.rate.toFixed(2)} → about ${(1 / chip.rate).toFixed(2)}×).`],
        ["Safety & consent", "Get permission before recording anyone. Never use voices to tease or bully. Start earphone volume low."],
      ],
      rubricTitle: "Quick rubric",
      rubric: [
        ["Strong", "Explains pitch, length and resonance changes with waveform and number evidence."],
        ["Developing", "Notices changes but explains only part of the cause or length change."],
        ["Needs support", "Claims only pitch changes, or records little observation."],
      ],
      footLeft: "Record → compare presets → lab → explain. Open Sound principles and the Quiz any time during the lesson.",
      footRight: "Voice Lab · 목소리 변신 연구소",
      feedback: appEn ? "Teacher feedback (GitHub Issues)" : "선생님 의견 (GitHub Issues)",
    };
    return enContent;
  }

  const koContent: SheetContent = {
    crumb: appEn ? "Home" : "홈으로",
    eyebrow: appEn ? "Teacher lesson card" : "교사용 수업 카드",
    h1: `${appDur} ${appEn ? "of science with your voice" : "동안 목소리로 과학하기"}`,
    lead: appEn
      ? `A ready-to-use ${appDur} activity for science, music, drama or English. Print the flow, questions, misconceptions and rubric on one A4 page.`
      : `과학·음악·연극·영어 수업에 바로 쓰는 ${appDur} 활동이에요. 인쇄하면 수업 흐름·관찰 질문·오개념 점검·루브릭이 A4 한 장에 들어가요.`,
    printBtn: appEn ? "Print lesson card (1 A4 page)" : "수업 카드 인쇄 (A4 1장)",
    rotationBtn: appEn ? "Print group rotation worksheet (1 A4 page)" : "모둠 순환 활동지 인쇄 (A4 1장)",
    classroomBtn: appEn ? "Open classroom mode" : "수업 모드로 진행",
    missionsBtn: appEn ? "Inquiry missions" : "탐구 미션",
    quizBtn: appEn ? "Quiz preview" : "퀴즈 미리 보기",
    helpBtn: appEn ? "Sound principles" : "교사용 소리 원리",
    printHint: appEn
      ? "Turn off ‘Background graphics’ in the print dialog to save ink. The on-screen preview matches the A4 layout."
      : "인쇄 대화상자에서 ‘배경 그래픽’을 끄면 잉크를 아낄 수 있어요. 화면의 종이 미리보기는 실제 A4 배치와 비슷해요.",
    sheetKicker: "탐구 주제",
    sheetTitle: "내 목소리가 달라졌어요 — 소리의 높이·길이·울림 탐구",
    sheetBadge: `${duration}분 수업 카드`,
    goalsLabel: "배움 목표",
    goals:
      "① 재생 속도를 바꾸면 높이와 길이가 함께 변함을 설명한다. ② 필터·진폭 변조·에코가 파형을 어떻게 바꾸는지 관찰한다. ③ 소리를 안전하고 바르게 다루는 태도를 기른다.",
    curriculum:
      "교육과정 연계: 초등 과학 ‘소리의 성질’ · 중등 과학 ‘파동’ · 음악 ‘음색’ · 연극·영어 ‘표현과 전달’ 활동에 활용할 수 있어요.",
    metaTarget: "대상",
    metaTargetValue: "초·중·고 / 과학·음악·연극·영어",
    metaPrep: "준비",
    metaPrepValue: "태블릿·노트북·이어폰(선택)",
    flowTitle: `${duration}분 수업 흐름`,
    questionsTitle: "관찰 질문",
    questions: [
      "속도/높이를 바꾸면 파형의 길이와 소리의 높낮이는 각각 어떻게 달라지나요?",
      `로봇 효과에서 파형의 진폭(높이)은 어떤 규칙으로 변하나요? ${robot.robotHz}Hz는 1초에 몇 번 떨린다는 뜻인가요?`,
      "에코 시간을 길게 하면 파형의 오른쪽 끝은 어떻게 달라지나요? 에코 양을 0%로 하면 왜 꼬리가 사라질까요?",
      "같은 공유 링크를 친구가 열어 자기 목소리로 적용하면, 왜 서로 다른 소리가 날까요?",
    ],
    misconTitle: "오개념 점검",
    miscon: [
      ["“빠르게 하면 높이만 바뀐다?”", `아니요. 길이도 약 1/${chip.rate.toFixed(2)}로 함께 짧아져요.`],
      ["“에코는 새 소리를 만든다?”", "아니요. 같은 소리가 늦게 돌아와 겹치는 거예요."],
      ["“필터를 지나면 소리가 사라진다?”", "아니요. 일부 주파수 대역만 줄어요."],
    ],
    notesTitle: "교사 메모",
    notes: [
      ["준비물", "최신 Chrome·Edge·Safari·Firefox. 마이크는 HTTPS에서만 열려요. 권한을 거부하거나 마이크가 없으면 파일 불러오기로 같은 활동이 가능해요."],
      ["개인정보", "계정·회원가입이 없고 녹음은 서버로 전송되지 않아요. 새로고침하면 클립이 사라지고, 내려받은 파일만 기기에 남아요."],
      ["평가 팁", `‘높이만 바뀐다’는 오개념을 다룰 때 파형의 가로 길이를 함께 짚어 주세요. 길이 변화(×${chip.rate.toFixed(2)} → 약 ${(1 / chip.rate).toFixed(2)}배)를 근거로 말하게 합니다.`],
      ["안전·동의", "타인의 목소리는 반드시 허락을 받고, 놀리거나 괴롭히는 용도로 쓰지 않아요. 이어폰 볼륨은 낮게 시작해요."],
    ],
    rubricTitle: "평가 루브릭",
    rubric: [
      ["잘함", "파형·수치 근거를 들어 높이·길이·울림의 변화를 정확히 설명한다."],
      ["보통", "변화는 관찰했으나 까닭이나 길이 변화를 일부만 설명한다."],
      ["도움 필요", "높이만 바뀐다고 설명하거나 관찰 기록이 부족하다."],
    ],
    footLeft: "녹음 → 프리셋 비교 → 실험실 → 원리 정리 · 수업 중 언제든 소리 원리와 퀴즈를 함께 열 수 있어요.",
    footRight: "목소리 변신 연구소 · Voice Lab",
    feedback: appEn ? "Teacher feedback (GitHub Issues)" : "선생님 의견 (GitHub Issues)",
  };
  return koContent;
}

function sheetMarkup(c: SheetContent, duration: ClassDuration, sheetEn: boolean): string {
  const flow = buildClassFlow(duration, sheetEn ? "en" : "ko");
  return `
    <header class="sheet-head">
      <div class="sheet-brand">${brandMark(34)}<div><strong>목소리 변신 연구소</strong><span>VOICE LAB · ${c.sheetBadge}</span></div></div>
      <div class="sheet-meta"><span>${c.metaTarget}</span> ${c.metaTargetValue} <span class="sheet-meta__sep">|</span> <span>${c.metaPrep}</span> ${c.metaPrepValue}</div>
    </header>

    <div class="sheet-title">
      <p class="sheet-kicker">${c.sheetKicker}</p>
      <h1>${c.sheetTitle}</h1>
      <p class="sheet-goal"><strong>${c.goalsLabel}</strong> ${c.goals}</p>
      <p class="sheet-goal sheet-curriculum">${c.curriculum}</p>
    </div>

    <section class="sheet-section" aria-labelledby="sheet-flow-title">
      <h2 id="sheet-flow-title"><span>01</span> ${c.flowTitle}</h2>
      <ol class="flow-list">
        ${flow.map((step) => `<li><span class="flow-time">${step.time}</span><div class="flow-body"><strong>${step.title}</strong><p>${step.text}</p></div></li>`).join("")}
      </ol>
    </section>

    <div class="sheet-lower">
      <div class="sheet-lower__col">
        <section class="sheet-section sheet-questions" aria-labelledby="sheet-q-title">
          <h2 id="sheet-q-title"><span>02</span> ${c.questionsTitle}</h2>
          <ol class="question-list">
            ${c.questions.map((question) => `<li>${question}</li>`).join("")}
          </ol>
        </section>
        <section class="sheet-section sheet-misconceptions" aria-labelledby="sheet-m-title">
          <h2 id="sheet-m-title"><span>03</span> ${c.misconTitle}</h2>
          <ul class="miscon-list">
            ${c.miscon.map(([q, a]) => `<li><strong>${q}</strong> ${a}</li>`).join("")}
          </ul>
        </section>
      </div>
      <div class="sheet-lower__col">
        <section class="sheet-section sheet-notes" aria-labelledby="sheet-note-title">
          <h2 id="sheet-note-title"><span>04</span> ${c.notesTitle}</h2>
          <ul class="note-list">
            ${c.notes.map(([head, text]) => `<li><b>${head}</b> ${text}</li>`).join("")}
          </ul>
        </section>
        <section class="sheet-section sheet-rubric" aria-labelledby="sheet-r-title">
          <h2 id="sheet-r-title"><span>05</span> ${c.rubricTitle}</h2>
          <ul class="rubric-list">
            ${c.rubric.map(([level, text]) => `<li><b>${level}</b> ${text}</li>`).join("")}
          </ul>
        </section>
      </div>
    </div>

    <footer class="sheet-foot">
      <span>${c.footLeft}</span>
      <span>${c.footRight}</span>
    </footer>
  `;
}

function rotationSheetMarkup(sheetEn: boolean): string {
  const t = (ko: string, enText: string): string => (sheetEn ? enText : ko);
  return `
    <header class="sheet-head">
      <div class="sheet-brand">${brandMark(34)}<div><strong>목소리 변신 연구소</strong><span>VOICE LAB · ${t("모둠 순환 활동지", "GROUP ROTATION WORKSHEET")}</span></div></div>
      <div class="sheet-meta"><span>${t("모둠", "Group")}</span> ___________ <span class="sheet-meta__sep">|</span> <span>${t("날짜", "Date")}</span> ___________</div>
    </header>
    <div class="sheet-title rotation-title">
      <p class="sheet-kicker">${t("모둠 활동", "GROUP ACTIVITY")}</p>
      <h1>${t("4개 스테이션 · 8분씩 돌며 파형의 변화를 기록해요", "Four stations · 8 minutes each to record waveform changes")}</h1>
      <p class="sheet-goal">${t(
        "역할 카드를 하나씩 맡고 8분마다 다음 스테이션으로 옮겨요. 각 스테이션에서 바꾼 값과 관찰한 내용을 적으세요.",
        "Take one role card each and move to the next station every 8 minutes. Record the values you changed and what you observed.",
      )}</p>
    </div>
    <section class="sheet-section rotation-roles">
      <h2><span>01</span> ${t("모둠 역할 카드", "Group role cards")}</h2>
      <div class="rotation-role-grid">
        ${CLASSROOM_ROLES.map(
          (role) => `<article class="rotation-role-card"><strong>${sheetEn ? role.en : role.ko}</strong><p>${sheetEn ? role.dutyEn : role.dutyKo}</p><span class="rotation-blank">${t("이름", "Name")}: ________</span></article>`,
        ).join("")}
      </div>
    </section>
    <section class="sheet-section rotation-stations">
      <h2><span>02</span> ${t("스테이션 기록표", "Station record sheet")}</h2>
      <div class="rotation-station-grid">
        ${STATION_CARDS.map(
          (station, index) => `
          <article class="rotation-station-card">
            <header><span>${String(index + 1).padStart(2, "0")}</span><strong>${sheetEn ? station.en : station.ko}</strong></header>
            <p>${sheetEn ? station.questionEn : station.questionKo}</p>
            <div class="rotation-lines"><span></span><span></span><span></span></div>
          </article>`,
        ).join("")}
      </div>
    </section>
    <footer class="sheet-foot">
      <span>${t("속도 → 필터 → 로봇 → 에코 · 수업 모드에서 ‘모둠 순환’을 켜면 8분 타이머로 진행할 수 있어요.", "Speed → filters → robot → echo · Turn on Group rotation in Class mode for an 8-minute timer.")}</span>
      <span>${t("목소리 변신 연구소 · Voice Lab", "Voice Lab · 목소리 변신 연구소")}</span>
    </footer>
  `;
}

export function renderClassView(): View {
  const el = document.createElement("div");
  el.className = "view class-view";
  const appEn = getLanguage() === "en";
  let duration: ClassDuration = 40;
  let sheetEn = appEn;

  const build = (): void => {
    const c = buildContent(duration, sheetEn, appEn);
    el.innerHTML = `
      <div class="page-top no-print">
        <a class="crumb" href="#/home">${icon("arrow-left", 16)} ${c.crumb}</a>
        <span class="step-tag">TEACHER GUIDE · A4 1 PAGE</span>
      </div>

      <header class="page-head no-print">
        <p class="eyebrow">${c.eyebrow}</p>
        <h1>${c.h1}</h1>
        <p>${c.lead}</p>
        <div class="class-options">
          <div class="class-option-group" role="group" aria-label="${tr("수업 시간", "Lesson length")}">
            <span class="class-option-label">${tr("수업 시간", "Lesson length")}</span>
            ${CLASS_DURATIONS.map(
              (item) =>
                `<button type="button" class="btn btn--ghost btn--small class-choice" data-class-duration="${item}" aria-pressed="${item === duration ? "true" : "false"}">${tr(`${item}분`, `${item} min`)}</button>`,
            ).join("")}
          </div>
          <div class="class-option-group" role="group" aria-label="${tr("인쇄 언어", "Print language")}">
            <span class="class-option-label">${tr("인쇄 언어", "Print language")}</span>
            <button type="button" class="btn btn--ghost btn--small class-choice" data-sheet-lang="ko" aria-pressed="${sheetEn ? "false" : "true"}">한국어</button>
            <button type="button" class="btn btn--ghost btn--small class-choice" data-sheet-lang="en" aria-pressed="${sheetEn ? "true" : "false"}">English</button>
          </div>
        </div>
        <div class="class-toolbar">
          <button type="button" class="btn btn--primary" id="class-print">${icon("print", 19)} ${c.printBtn}</button>
          <button type="button" class="btn btn--secondary" id="class-print-rotation">${icon("print", 18)} ${c.rotationBtn}</button>
          <a class="btn btn--secondary" href="#/classroom">${icon("clock", 18)} ${c.classroomBtn}</a>
          <a class="btn btn--secondary" href="#/missions">${icon("pin", 18)} ${c.missionsBtn}</a>
          <a class="btn btn--ghost" href="#/quiz">${icon("lightbulb", 18)} ${c.quizBtn}</a>
          <a class="btn btn--ghost" href="#/help">${icon("help", 18)} ${c.helpBtn}</a>
        </div>
        <p class="field-hint no-print">${c.printHint}</p>
        <p class="field-hint no-print class-feedback-link">
          <a href="https://github.com/WBmaker2/voice-lab/issues" target="_blank" rel="noopener noreferrer">${icon("chat", 14)} ${c.feedback}</a>
        </p>
      </header>

      <article class="print-sheet" id="print-sheet" data-duration="${duration}" data-sheet-lang="${sheetEn ? "en" : "ko"}" aria-label="${c.sheetTitle}">
        ${sheetMarkup(c, duration, sheetEn)}
      </article>

      <article class="print-sheet rotation-sheet" id="rotation-sheet" aria-label="${sheetEn ? "Group rotation worksheet" : "모둠 순환 활동지"}">
        ${rotationSheetMarkup(sheetEn)}
      </article>
    `;

    el.querySelectorAll<HTMLButtonElement>("[data-class-duration]").forEach((button) => {
      button.addEventListener("click", () => {
        const next = Number(button.dataset.classDuration);
        if (next !== 20 && next !== 40 && next !== 80) return;
        duration = next;
        build();
      });
    });
    el.querySelectorAll<HTMLButtonElement>("[data-sheet-lang]").forEach((button) => {
      button.addEventListener("click", () => {
        sheetEn = button.dataset.sheetLang === "en";
        build();
      });
    });
    el.querySelector<HTMLButtonElement>("#class-print")?.addEventListener("click", () => {
      delete document.body.dataset.printRotation;
      window.print();
    });
    el.querySelector<HTMLButtonElement>("#class-print-rotation")?.addEventListener("click", () => {
      document.body.dataset.printRotation = "true";
      const cleanup = (): void => {
        delete document.body.dataset.printRotation;
        window.removeEventListener("afterprint", cleanup);
      };
      window.addEventListener("afterprint", cleanup);
      window.print();
      window.setTimeout(cleanup, 800);
    });
  };

  build();

  return {
    el,
    destroy() {
      delete document.body.dataset.printRotation;
    },
  };
}
