import { QUIZ_QUESTIONS } from "../domain/quiz";
import { qs, qsa } from "./dom";
import { icon } from "./icons";
import type { View } from "./view";

const LETTERS = ["A", "B", "C", "D"] as const;

export function renderQuizView(): View {
  const el = document.createElement("div");
  el.className = "view quiz-view";

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} 홈으로</a>
      <span class="step-tag">SOUND QUIZ · 4 QUESTIONS</span>
    </div>

    <header class="page-head">
      <p class="eyebrow">소리 원리 퀴즈</p>
      <h1>들어 본 소리, 원리로 설명해 볼까요?</h1>
      <p>답을 고르면 바로 맞는지와 이유를 알려 줘요. 점수는 어디에도 저장하지 않으니 편하게 도전해 보세요.</p>
    </header>

    <section class="quiz-meter panel" aria-label="퀴즈 진행 상황">
      <div class="quiz-meter__text">
        <span class="led" aria-hidden="true"></span>
        <span id="quiz-progress-text" role="status" aria-live="polite">0 / 4 문제 완료</span>
      </div>
      <progress id="quiz-progress" max="${QUIZ_QUESTIONS.length}" value="0" aria-label="푼 문제 수"></progress>
    </section>

    <ol class="quiz-list">
      ${QUIZ_QUESTIONS.map(
        (question, qIndex) => `
        <li class="panel quiz-card" data-question="${question.id}">
          <div class="quiz-card__top">
            <span class="quiz-card__num">Q${qIndex + 1}</span>
            <span class="quiz-topic">${question.topic}</span>
          </div>
          <h2 id="quiz-title-${qIndex}" class="quiz-prompt">${question.prompt}</h2>
          <div class="quiz-options" role="group" aria-labelledby="quiz-title-${qIndex}">
            ${question.options
              .map(
                (option, oIndex) => `
              <button type="button" class="quiz-option" data-q="${qIndex}" data-o="${oIndex}" aria-pressed="false">
                <span class="quiz-option__letter" aria-hidden="true">${LETTERS[oIndex]}</span>
                <span class="quiz-option__text">${option}</span>
                <span class="quiz-option__mark" aria-hidden="true"></span>
              </button>`,
              )
              .join("")}
          </div>
          <div class="quiz-feedback" id="quiz-feedback-${qIndex}" role="status" aria-live="polite" hidden></div>
        </li>`,
      ).join("")}
    </ol>

    <section class="panel quiz-result" id="quiz-result" aria-labelledby="quiz-result-title" hidden>
      <span class="quiz-result__icon" aria-hidden="true">${icon("sparkle", 28)}</span>
      <p class="eyebrow">QUIZ COMPLETE</p>
      <h2 id="quiz-result-title" tabindex="-1">4문제를 모두 풀었어요!</h2>
      <p class="quiz-result__score" id="quiz-result-score"></p>
      <p class="quiz-result__note" id="quiz-result-note"></p>
      <div class="quiz-result__actions">
        <button type="button" class="btn btn--primary" id="quiz-reset">${icon("reset", 18)} 다시 풀기</button>
        <a class="btn btn--secondary" href="#/help">${icon("book", 18)} 소리 원리 다시 보기</a>
        <a class="btn btn--ghost" href="#/lab">${icon("flask", 18)} 실험실 가기</a>
      </div>
    </section>
  `;

  const answers: Array<number | null> = QUIZ_QUESTIONS.map(() => null);
  const progressText = qs<HTMLElement>(el, "#quiz-progress-text");
  const progressBar = qs<HTMLProgressElement>(el, "#quiz-progress");
  const resultPanel = qs<HTMLElement>(el, "#quiz-result");
  const resultScore = qs<HTMLElement>(el, "#quiz-result-score");
  const resultNote = qs<HTMLElement>(el, "#quiz-result-note");

  const updateProgress = (): void => {
    const answered = answers.filter((value) => value !== null).length;
    const correct = answers.filter((value, index) => value === QUIZ_QUESTIONS[index].answerIndex).length;
    progressBar.value = answered;
    progressText.textContent =
      answered === QUIZ_QUESTIONS.length
        ? `4 / 4 문제 완료 · ${correct}문제 정답`
        : `${answered} / ${QUIZ_QUESTIONS.length} 문제 완료 · 지금까지 ${correct}문제 정답`;
  };

  const finishIfDone = (): void => {
    const answered = answers.filter((value) => value !== null).length;
    if (answered < QUIZ_QUESTIONS.length) {
      resultPanel.hidden = true;
      return;
    }
    const correct = answers.filter((value, index) => value === QUIZ_QUESTIONS[index].answerIndex).length;
    resultScore.textContent = `맞힌 문제: ${QUIZ_QUESTIONS.length}문제 중 ${correct}문제`;
    resultNote.textContent =
      correct === QUIZ_QUESTIONS.length
        ? "모두 맞혔어요! 속도·필터·에코·진폭 변조의 원리를 정확히 이해했어요."
        : correct >= 2
          ? "잘했어요! 아쉽게 틀린 문제의 해설을 다시 읽고, 실험실에서 직접 소리를 바꿔 확인해 보세요."
          : "괜찮아요. 소리 원리 도움말을 다시 본 뒤 자신 있게 도전해 보세요.";
    resultPanel.hidden = false;
  };

  const handleAnswer = (qIndex: number, oIndex: number): void => {
    if (answers[qIndex] !== null) return;
    const question = QUIZ_QUESTIONS[qIndex];
    answers[qIndex] = oIndex;
    const card = qs<HTMLElement>(el, `[data-question="${question.id}"]`);
    const buttons = qsa<HTMLButtonElement>(card, ".quiz-option");
    const correct = oIndex === question.answerIndex;

    buttons.forEach((button, index) => {
      const isChosen = index === oIndex;
      const isCorrectOption = index === question.answerIndex;
      button.setAttribute("aria-disabled", "true");
      button.setAttribute("aria-pressed", isChosen ? "true" : "false");
      button.classList.toggle("is-correct", isCorrectOption);
      button.classList.toggle("is-wrong", isChosen && !correct);
      button.classList.toggle("is-dimmed", !isCorrectOption && !isChosen);
      const mark = button.querySelector<HTMLElement>(".quiz-option__mark");
      if (mark) mark.innerHTML = isCorrectOption ? icon("check", 18) : isChosen ? icon("x", 18) : "";
    });

    const feedback = qs<HTMLElement>(el, `#quiz-feedback-${qIndex}`);
    const selectedLabel = LETTERS[oIndex];
    const answerLabel = LETTERS[question.answerIndex];
    feedback.hidden = false;
    feedback.className = `quiz-feedback ${correct ? "quiz-feedback--correct" : "quiz-feedback--wrong"}`;
    feedback.innerHTML = `
      <p class="quiz-feedback__verdict">
        <span class="quiz-feedback__icon">${icon(correct ? "check" : "x", 18)}</span>
        <strong>${correct ? `맞아요! ${selectedLabel}가 정답이에요.` : `아쉬워요. 선택한 답은 ${selectedLabel}, 정답은 ${answerLabel}예요.`}</strong>
      </p>
      <p class="quiz-feedback__why">${question.explanation}</p>
    `;

    updateProgress();
    finishIfDone();
  };

  qsa<HTMLButtonElement>(el, ".quiz-option").forEach((button) => {
    button.addEventListener("click", () => {
      const q = Number(button.dataset.q);
      const o = Number(button.dataset.o);
      if (Number.isInteger(q) && Number.isInteger(o)) handleAnswer(q, o);
    });
  });

  qs<HTMLButtonElement>(el, "#quiz-reset").addEventListener("click", () => {
    answers.fill(null);
    qsa<HTMLButtonElement>(el, ".quiz-option").forEach((button) => {
      button.removeAttribute("aria-disabled");
      button.setAttribute("aria-pressed", "false");
      button.classList.remove("is-correct", "is-wrong", "is-dimmed");
      const mark = button.querySelector<HTMLElement>(".quiz-option__mark");
      if (mark) mark.innerHTML = "";
    });
    qsa<HTMLElement>(el, ".quiz-feedback").forEach((feedback) => {
      feedback.hidden = true;
      feedback.innerHTML = "";
    });
    resultPanel.hidden = true;
    updateProgress();
    el.scrollIntoView({ behavior: "auto", block: "start" });
    qsa<HTMLButtonElement>(el, ".quiz-option")[0]?.focus({ preventScroll: true });
  });

  updateProgress();
  return { el, destroy() {} };
}
