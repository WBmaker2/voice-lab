import { QUIZ_QUESTIONS, quizExplanation, quizOptions, quizPrompt, quizTopic } from "../domain/quiz";
import { tr } from "../i18n";
import { qs, qsa } from "./dom";
import { icon } from "./icons";
import type { View } from "./view";

const LETTERS = ["A", "B", "C", "D"] as const;

export function renderQuizView(): View {
  const el = document.createElement("div");
  el.className = "view quiz-view";
  const en = tr("ko", "en") === "en";

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} ${tr("홈으로", "Home")}</a>
      <span class="step-tag">SOUND QUIZ · 4 QUESTIONS</span>
    </div>

    <header class="page-head">
      <p class="eyebrow">${tr("소리 원리 퀴즈", "SOUND PRINCIPLES QUIZ")}</p>
      <h1>${tr("들어 본 소리, 원리로 설명해 볼까요?", "Can you explain the sounds you heard?")}</h1>
      <p>${tr(
        "답을 고르면 바로 맞는지와 이유를 알려 줘요. 점수는 어디에도 저장하지 않으니 편하게 도전해 보세요.",
        "Choose an answer to see right away whether it is correct and why. Scores are never saved, so try freely.",
      )}</p>
    </header>

    <section class="quiz-meter panel" aria-label="${tr("퀴즈 진행 상황", "Quiz progress")}">
      <div class="quiz-meter__text">
        <span class="led" aria-hidden="true"></span>
        <span id="quiz-progress-text" role="status" aria-live="polite">0 / 4 ${tr("문제 완료", "answered")}</span>
      </div>
      <progress id="quiz-progress" max="${QUIZ_QUESTIONS.length}" value="0" aria-label="${tr("푼 문제 수", "Questions answered")}"></progress>
    </section>

    <ol class="quiz-list">
      ${QUIZ_QUESTIONS.map((question, qIndex) => {
        const options = quizOptions(question, en ? "en" : "ko");
        return `
        <li class="panel quiz-card" data-question="${question.id}">
          <div class="quiz-card__top">
            <span class="quiz-card__num">Q${qIndex + 1}</span>
            <span class="quiz-topic">${quizTopic(question, en ? "en" : "ko")}</span>
          </div>
          <h2 id="quiz-title-${qIndex}" class="quiz-prompt">${quizPrompt(question, en ? "en" : "ko")}</h2>
          <div class="quiz-options" role="group" aria-labelledby="quiz-title-${qIndex}">
            ${options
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
        </li>`;
      }).join("")}
    </ol>

    <section class="panel quiz-result" id="quiz-result" aria-labelledby="quiz-result-title" hidden>
      <span class="quiz-result__icon" aria-hidden="true">${icon("sparkle", 28)}</span>
      <p class="eyebrow">QUIZ COMPLETE</p>
      <h2 id="quiz-result-title" tabindex="-1">${tr("4문제를 모두 풀었어요!", "You finished all four questions!")}</h2>
      <p class="quiz-result__score" id="quiz-result-score"></p>
      <p class="quiz-result__note" id="quiz-result-note"></p>
      <div class="quiz-result__actions">
        <button type="button" class="btn btn--primary" id="quiz-reset">${icon("reset", 18)} ${tr("다시 풀기", "Try again")}</button>
        <a class="btn btn--secondary" href="#/help">${icon("book", 18)} ${tr("소리 원리 다시 보기", "Review sound principles")}</a>
        <a class="btn btn--ghost" href="#/lab">${icon("flask", 18)} ${tr("실험실 가기", "Go to the Lab")}</a>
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
        ? `${en ? "4 / 4 answered" : "4 / 4 문제 완료"} · ${en ? `${correct} correct` : `${correct}문제 정답`}`
        : `${answered} / ${QUIZ_QUESTIONS.length} ${en ? "answered" : "문제 완료"} · ${
            en ? `${correct} correct so far` : `지금까지 ${correct}문제 정답`
          }`;
  };

  const finishIfDone = (): void => {
    const answered = answers.filter((value) => value !== null).length;
    if (answered < QUIZ_QUESTIONS.length) {
      resultPanel.hidden = true;
      return;
    }
    const correct = answers.filter((value, index) => value === QUIZ_QUESTIONS[index].answerIndex).length;
    resultScore.textContent = en
      ? `Score: ${correct} out of ${QUIZ_QUESTIONS.length} correct`
      : `맞힌 문제: ${QUIZ_QUESTIONS.length}문제 중 ${correct}문제`;
    resultNote.textContent = en
      ? correct === QUIZ_QUESTIONS.length
        ? "All correct! You understand speed, filters, echo and amplitude wobble."
        : correct >= 2
          ? "Well done! Read the explanations for the ones you missed, then try the effect in the Lab."
          : "That's okay. Review the Sound Principles guide, then try again with confidence."
      : correct === QUIZ_QUESTIONS.length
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
    const verdict = correct
      ? en
        ? `Correct! ${selectedLabel} is the answer.`
        : `맞아요! ${selectedLabel}가 정답이에요.`
      : en
        ? `Not quite. You chose ${selectedLabel}; the answer is ${answerLabel}.`
        : `아쉬워요. 선택한 답은 ${selectedLabel}, 정답은 ${answerLabel}예요.`;
    const why = quizExplanation(question, en ? "en" : "ko");
    const verdictP = document.createElement("p");
    verdictP.className = "quiz-feedback__verdict";
    const verdictIcon = document.createElement("span");
    verdictIcon.className = "quiz-feedback__icon";
    verdictIcon.innerHTML = icon(correct ? "check" : "x", 18);
    const verdictText = document.createElement("strong");
    verdictText.textContent = verdict;
    verdictP.append(verdictIcon, verdictText);
    const whyP = document.createElement("p");
    whyP.className = "quiz-feedback__why";
    whyP.textContent = why;
    feedback.replaceChildren(verdictP, whyP);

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
      feedback.replaceChildren();
    });
    resultPanel.hidden = true;
    updateProgress();
    el.scrollIntoView({ behavior: "auto", block: "start" });
    qsa<HTMLButtonElement>(el, ".quiz-option")[0]?.focus({ preventScroll: true });
  });

  updateProgress();
  return { el, destroy() {} };
}
