import { getPreset } from "../domain/presets";
import { getLanguage } from "../i18n";
import { qs } from "./dom";
import { brandMark, icon } from "./icons";
import type { View } from "./view";

export function renderClassView(): View {
  const el = document.createElement("div");
  el.className = "view class-view";
  const en = getLanguage() === "en";
  const chip = getPreset("chipmunk").params;
  const giant = getPreset("giant").params;
  const robot = getPreset("robot").params;

  const c = en
    ? {
        crumb: "Home",
        eyebrow: "Teacher lesson card",
        h1: "40 minutes of science with your voice",
        lead: "A one-period activity for science, music, drama or English. Print it and the whole 40-minute flow, observation questions, misconceptions and rubric fit on one A4 page.",
        printBtn: "Print lesson card (1 A4 page)",
        classroomBtn: "Open classroom mode",
        missionsBtn: "Inquiry missions",
        quizBtn: "Quiz preview",
        helpBtn: "Sound principles",
        printHint: "Turn off ‘Background graphics’ in the print dialog to save ink. The on-screen preview matches the A4 layout.",
        sheetKicker: "INQUIRY TOPIC",
        sheetTitle: "My voice changed! — Exploring pitch, length and resonance",
        goals:
          "① Explain that changing playback rate changes both pitch and length. ② Observe how filters, amplitude modulation and echo reshape a waveform. ③ Build a safe, respectful habit of handling voices.",
        curriculum:
          "Curriculum links: elementary science (properties of sound) · middle-school science (waves) · music (timbre) · drama & English (expression and delivery).",
        metaTarget: "Target",
        metaTargetValue: "Grades 4–10 · science, music, drama, English",
        metaPrep: "Prep",
        metaPrepValue: "Tablet / laptop, earphones (optional)",
        flowTitle: "40-minute lesson flow",
        flow: [
          {
            time: "0–5 min",
            title: "Warm-up · Sound has a shape",
            text: "Say a short sentence, then discuss in pairs what might differ using only the waveform. “Today we will reshape this waveform ourselves.”",
          },
          {
            time: "5–12 min",
            title: "Record · prepare your voice",
            text: "Record a 3–5 second sentence. The microphone permission appears only after pressing Record, and it auto-stops at 10 s. No microphone? Load an audio file instead.",
          },
          {
            time: "12–22 min",
            title: "Compare presets · Chipmunk vs Giant",
            text: `Apply Chipmunk (×${chip.rate.toFixed(2)}) and Giant (×${giant.rate.toFixed(2)}) in turn, switching between original and transformed. Record waveform length, height and how each sounds. Ask: “Does fast playback change only pitch, or length too?”`,
          },
          {
            time: "22–32 min",
            title: "Lab inquiry · one variable at a time",
            text: `Groups take one variable: rate/pitch, robot wobble (${robot.robotHz} Hz), echo mix & time, tone (low ↔ high), or volume. Record values and waveform changes, then share the recipe with another group using the share link.`,
          },
          {
            time: "32–38 min",
            title: "Explain · quiz & one-sentence science",
            text: "Solve the four Sound Quiz questions, then each group explains one effect: “We changed ___ by ___ and the waveform became ___.” Name that Robot wobbles amplitude at a steady rate.",
          },
          {
            time: "38–40 min",
            title: "Save & wrap up · consent and safety",
            text: "Only those who want a file press Download WAV. Clips live in memory, so clear shared devices with New recording. Ask permission before recording friends, and never listen loudly for long.",
          },
        ],
        questionsTitle: "Observation questions",
        questions: [
          "When you change rate/pitch, how do the waveform length and the perceived pitch each change?",
          "In Robot, what pattern does the waveform amplitude follow? How many times per second does 45 Hz wobble?",
          "When echo time gets longer, what happens to the right end of the waveform? Why does 0% echo mix remove the tail?",
          "If a friend opens the same share link and applies it to their own voice, why does it sound different?",
        ],
        misconTitle: "Misconception checks",
        miscon: [
          ["“Faster playback only raises pitch.”", "No — length also shrinks to about 1 ÷ 1.70."],
          ["“Echo creates a new sound.”", "No — the same sound returns later and overlaps."],
          ["“A filter deletes everything.”", "No — it only reduces some frequency bands."],
        ],
        notesTitle: "Teacher notes",
        notes: [
          ["Preparation", "Use a recent Chrome, Edge, Safari or Firefox. Microphones need HTTPS. If permission is denied or no microphone exists, file import enables the same activity."],
          ["Privacy", "No accounts, no sign-up, no uploads. Refreshing clears clips; only downloaded WAV/PNG files remain on the device."],
          ["Assessment tip", "Challenge “only pitch changes” by pointing at waveform width. Ask students to justify with length ratios (e.g. ×1.70 → about 0.59×)."],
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
        feedback: "Teacher feedback (GitHub Issues)",
      }
    : {
        crumb: "홈으로",
        eyebrow: "교사용 수업 카드",
        h1: "40분 동안 목소리로 과학하기",
        lead: "과학·음악·연극·영어 수업 어디에나 붙여 쓸 수 있는 한 차시 활동이에요. 인쇄하면 A4 한 장에 수업 흐름·관찰 질문·오개념 점검·루브릭이 모두 들어가요.",
        printBtn: "수업 카드 인쇄 (A4 1장)",
        classroomBtn: "수업 모드로 진행",
        missionsBtn: "탐구 미션",
        quizBtn: "퀴즈 미리 보기",
        helpBtn: "교사용 소리 원리",
        printHint: "인쇄 대화상자에서 ‘배경 그래픽’을 끄면 잉크를 아낄 수 있어요. 화면의 종이 미리보기는 실제 A4 비율과 비슷하게 보여요.",
        sheetKicker: "탐구 주제",
        sheetTitle: "내 목소리가 달라졌어요 — 소리의 높이·길이·울림 탐구",
        goals:
          "① 재생 속도를 바꾸면 높이와 길이가 함께 변함을 설명한다. ② 필터·진폭 변조·에코가 파형을 어떻게 바꾸는지 관찰한다. ③ 소리를 안전하고 바르게 다루는 태도를 기른다.",
        curriculum:
          "교육과정 연계: 초등 과학 ‘소리의 성질’ · 중등 과학 ‘파동’ · 음악 ‘음색’ · 연극·영어 ‘표현과 전달’ 활동에 활용할 수 있어요.",
        metaTarget: "대상",
        metaTargetValue: "초·중·고 / 과학·음악·연극·영어",
        metaPrep: "준비",
        metaPrepValue: "태블릿·노트북·이어폰(선택)",
        flowTitle: "40분 수업 흐름",
        flow: [
          {
            time: "0–5분",
            title: "들어가기 · 소리도 ‘모양’이 있어요",
            text: "짧은 문장을 말하게 하고, 소리 없이 파형만 보고 무엇이 다른지 짝과 이야기한다. “오늘은 이 파형을 내 손으로 바꿔 봅니다.”",
          },
          {
            time: "5–12분",
            title: "녹음 · 내 목소리 준비",
            text: "3~5초 문장을 녹음한다. 녹음 시작을 누를 때만 마이크 권한을 묻고, 최대 10초에서 자동으로 멈춘다. 마이크가 없으면 오디오 파일 불러오기로 대체한다.",
          },
          {
            time: "12–22분",
            title: "프리셋 비교 · 다람쥐 vs 거인",
            text: `다람쥐(×${chip.rate.toFixed(2)})와 거인(×${giant.rate.toFixed(2)})을 차례로 적용하고 원본과 번갈아 듣는다. 파형의 길이와 높이, 들리는 느낌을 관찰 노트에 적는다. “빠르게 하면 높이만 바뀔까, 길이도 바뀔까?”`,
          },
          {
            time: "22–32분",
            title: "실험실 탐구 · 한 번에 하나만 바꾸기",
            text: `모둠별로 변인을 하나씩 맡는다: 속도/높이, 로봇 변조(${robot.robotHz}Hz), 에코 양·시간, 톤(저음↔고음), 음량. 바꾼 값과 파형의 변화를 기록하고 공유 링크로 같은 설정을 친구에게 전한다.`,
          },
          {
            time: "32–38분",
            title: "원리 정리 · 퀴즈와 설명 만들기",
            text: "소리 원리 퀴즈 4문항을 풀고, 모둠별로 한 효과를 골라 “우리는 ○○을 ○○만큼 바꿨더니 파형이 ○○해졌다” 문장으로 설명한다. 로봇은 진폭이 규칙적으로 떨린다는 점을 짚어 준다.",
          },
          {
            time: "38–40분",
            title: "저장과 정리 · 허락과 안전",
            text: "원하는 학생만 WAV 내려받기로 저장한다. 클립은 메모리에만 있으므로 공용 기기에서는 새로 녹음으로 비운다. 친구 목소리는 허락받고, 큰 소리로 오래 듣지 않는다.",
          },
        ],
        questionsTitle: "관찰 질문",
        questions: [
          "속도/높이를 바꾸면 파형의 길이와 소리의 높낮이는 각각 어떻게 달라지나요?",
          `로봇 효과에서 파형의 진폭(높이)은 어떤 규칙으로 변하나요? ${robot.robotHz}Hz는 1초에 몇 번 떨린다는 뜻인가요?`,
          "에코 시간을 길게 하면 파형의 오른쪽 끝은 어떻게 달라지나요? 에코 양을 0%로 하면 왜 꼬리가 사라질까요?",
          "같은 공유 링크를 친구가 열어 자기 목소리로 적용하면, 왜 서로 다른 소리가 날까요?",
        ],
        misconTitle: "오개념 점검",
        miscon: [
          ["“빠르게 하면 높이만 바뀐다?”", "아니요. 길이도 약 1/1.70로 함께 짧아져요."],
          ["“에코는 새 소리를 만든다?”", "아니요. 같은 소리가 늦게 돌아와 겹치는 거예요."],
          ["“필터를 지나면 소리가 사라진다?”", "아니요. 일부 주파수 대역만 줄어요."],
        ],
        notesTitle: "교사 메모",
        notes: [
          ["준비물", "최신 Chrome·Edge·Safari·Firefox. 마이크는 HTTPS에서만 열려요. 권한을 거부하거나 마이크가 없으면 파일 불러오기로 같은 활동이 가능해요."],
          ["개인정보", "계정·회원가입이 없고 녹음은 서버로 전송되지 않아요. 새로고침하면 클립이 사라지고, 내려받은 파일만 기기에 남아요."],
          ["평가 팁", "‘높이만 바뀐다’는 오개념을 다룰 때 파형의 가로 길이를 함께 짚어 주세요. 길이 변화(×1.70 → 약 0.59배)를 근거로 말하게 합니다."],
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
        feedback: "선생님 의견 (GitHub Issues)",
      };

  el.innerHTML = `
    <div class="page-top no-print">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} ${c.crumb}</a>
      <span class="step-tag">TEACHER GUIDE · A4 1 PAGE</span>
    </div>

    <header class="page-head no-print">
      <p class="eyebrow">${c.eyebrow}</p>
      <h1>${c.h1}</h1>
      <p>${c.lead}</p>
      <div class="class-toolbar">
        <button type="button" class="btn btn--primary" id="class-print">${icon("print", 19)} ${c.printBtn}</button>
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

    <article class="print-sheet" id="print-sheet" aria-label="${c.sheetTitle}">
      <header class="sheet-head">
        <div class="sheet-brand">${brandMark(34)}<div><strong>목소리 변신 연구소</strong><span>VOICE LAB · ${en ? "40-MINUTE LESSON CARD" : "40분 수업 카드"}</span></div></div>
        <div class="sheet-meta"><span>${c.metaTarget}</span> ${c.metaTargetValue} <span class="sheet-meta__sep">|</span> <span>${c.metaPrep}</span> ${c.metaPrepValue}</div>
      </header>

      <div class="sheet-title">
        <p class="sheet-kicker">${c.sheetKicker}</p>
        <h1>${c.sheetTitle}</h1>
        <p class="sheet-goal"><strong>${en ? "Goals" : "배움 목표"}</strong> ${c.goals}</p>
        <p class="sheet-goal sheet-curriculum">${c.curriculum}</p>
      </div>

      <section class="sheet-section" aria-labelledby="sheet-flow-title">
        <h2 id="sheet-flow-title"><span>01</span> ${c.flowTitle}</h2>
        <ol class="flow-list">
          ${c.flow
            .map(
              (step) => `<li><span class="flow-time">${step.time}</span><div class="flow-body"><strong>${step.title}</strong><p>${step.text}</p></div></li>`,
            )
            .join("")}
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
    </article>
  `;

  qs<HTMLButtonElement>(el, "#class-print").addEventListener("click", () => {
    window.print();
  });

  return { el, destroy() {} };
}
