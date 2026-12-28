import { requestMainFileImport, startNewRecordingFlow } from "../app/actions";
import { SETTINGS_CHANGED_EVENT } from "../app/events";
import { store } from "../app/store";
import { formatDuration } from "../domain/format";
import { CORE_PRESETS, EXTRA_PRESETS, getPreset } from "../domain/presets";
import type { Settings } from "../domain/types";
import { confirmAction } from "./dialogs";
import { qs } from "./dom";
import { icon } from "./icons";
import { presetCardHtml } from "./preset-ui";
import type { View } from "./view";
import { showToast } from "./toast";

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
  const sourceText =
    store.clip.originalSource === "file" ? "파일에서 불러온 목소리" : "마이크로 녹음한 목소리";
  const resultText = store.clip.result
    ? `${store.clip.presetId ? getPreset(store.clip.presetId).label : "실험실 설정"} 결과가 준비돼 있어요`
    : "아직 변신하기 전이에요";
  return `
    <section class="resume-strip" aria-labelledby="resume-title" data-resume>
      <span class="resume-strip__icon">${icon(store.clip.originalSource === "file" ? "folder" : "mic", 22)}</span>
      <div class="resume-strip__copy">
        <p class="eyebrow">메모리에 준비된 목소리</p>
        <h2 id="resume-title">${formatDuration(store.clip.durationSec)} · ${resultText}</h2>
        <p class="resume-strip__meta">
          <span>${sourceText}</span>
          <span class="resume-strip__file" data-clip-name></span>
        </p>
      </div>
      <div class="resume-strip__actions">
        <a class="btn btn--primary btn--small" href="#/result">${icon("play", 16)} 이어서 변신하기</a>
        <button type="button" class="btn btn--ghost btn--small" data-discard-clip>${icon("trash", 16)} 버리기</button>
      </div>
    </section>
  `;
}

export function renderHome(): View {
  const el = document.createElement("div");
  el.className = "view home-view";
  const maxSec = store.settings.maxRecordSec;
  const clip = store.clip;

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
          <span class="hero-title__line">10초의 목소리,</span>
          <span class="hero-title__line hero-title__line--accent">아홉 가지 세계.</span>
        </h1>
        <p class="hero-lead">
          녹음 버튼을 누르고 말해 보세요. 다람쥐부터 우주까지, 내 목소리가 어떻게 달라지는지
          직접 듣고 파형으로 비교해요.
        </p>

        <div class="hero-actions">
          <button type="button" class="btn btn--primary btn--hero btn-pulse" id="home-record-btn">
            <span class="btn__icon">${icon("mic", 22)}</span>
            <span class="btn__text">
              <span class="btn__label">녹음 시작</span>
              <span class="btn__sub" id="home-record-limit">최대 ${maxSec}초 · 권한은 누를 때만</span>
            </span>
          </button>
          <button type="button" class="btn btn--secondary btn--hero" id="home-upload-btn">
            <span class="btn__icon">${icon("upload", 21)}</span>
            <span class="btn__text">
              <span class="btn__label">오디오 파일 불러오기</span>
              <span class="btn__sub">MP3 · WAV · M4A · OGG · 20MB 이하</span>
            </span>
          </button>
        </div>

        <ul class="hero-facts" aria-label="개인정보와 이용 안내">
          <li>${icon("lock", 15)} 이 기기에서만 변신해요 · 서버로 보내지 않아요</li>
          <li>${icon("clock", 15)} 클립은 메모리에만 · 새로고침하면 사라져요</li>
          <li>${icon("shield", 15)} 타인의 목소리는 꼭 허락을 받고 녹음해요</li>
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
            <span class="dial-core__sub">9 VOICES OUT</span>
          </div>
          <span class="dial-tag dial-tag--top">REC READY</span>
          <span class="dial-tag dial-tag--bottom">NO UPLOAD</span>
        </div>
        <p class="machine-caption"><span>01</span> 준비 <span>→</span> <span>02</span> 변신 <span>→</span> <span>03</span> 비교·저장</p>
      </div>
    </section>

    <div data-resume-slot>${resumeSectionHtml()}</div>

    <section class="section preset-section" aria-labelledby="preset-title">
      <header class="section-head">
        <div>
          <p class="eyebrow">TRANSFORM CARDS</p>
          <h2 id="preset-title" class="section-title">목소리를 바꾸는 다섯 가지 카드</h2>
        </div>
        <p class="section-lead">목소리를 준비한 뒤 결과 화면에서 카드를 고르면 바로 변신해요. 카드마다 무엇을 바꾸는지 먼저 읽어 보세요.</p>
      </header>
      <div class="preset-grid preset-grid--core">
        ${CORE_PRESETS.map((preset, index) => presetCardHtml(preset, index)).join("")}
      </div>
    </section>

    <section class="section preset-section" aria-labelledby="extra-title">
      <header class="section-head section-head--compact">
        <div>
          <p class="eyebrow">MORE EFFECTS</p>
          <h2 id="extra-title" class="section-title">더 많은 변신</h2>
        </div>
        <p class="section-lead">긴 리버브부터 세 겹 합창까지, 공간과 겹침을 더하는 네 가지 효과도 준비했어요.</p>
      </header>
      <div class="preset-grid preset-grid--extra">
        ${EXTRA_PRESETS.map((preset, index) => presetCardHtml(preset, index + 5)).join("")}
      </div>
    </section>

    <section class="section steps-section" aria-labelledby="steps-title">
      <header class="section-head section-head--compact">
        <div>
          <p class="eyebrow">HOW IT WORKS</p>
          <h2 id="steps-title" class="section-title">세 번의 클릭으로 끝나는 소리 실험</h2>
        </div>
      </header>
      <ol class="step-console">
        <li class="step-card">
          <span class="step-card__num">01</span>
          <span class="step-card__icon">${icon("mic", 22)}</span>
          <h3>준비</h3>
          <p>녹음하거나 오디오 파일을 불러와요. 길게 말해도 최대 ${maxSec}초에서 자르고, 피크를 -1dBFS로 고르게 맞춰요.</p>
        </li>
        <li class="step-card">
          <span class="step-card__num">02</span>
          <span class="step-card__icon">${icon("flask", 22)}</span>
          <h3>변신</h3>
          <p>프리셋 카드를 고르거나 실험실에서 속도·로봇 변조·에코·톤·음량을 직접 조절해요. 결과는 자동으로 재생되지 않아요.</p>
        </li>
        <li class="step-card">
          <span class="step-card__num">03</span>
          <span class="step-card__icon">${icon("download", 22)}</span>
          <h3>비교·저장</h3>
          <p>원본과 변신을 번갈아 듣고 파형으로 길이와 진폭을 비교해요. 마음에 들면 WAV나 파형 카드 PNG로 내려받아요.</p>
        </li>
      </ol>
    </section>

    <section class="section explore-section" aria-labelledby="explore-title">
      <header class="section-head section-head--compact">
        <div>
          <p class="eyebrow">KEEP EXPLORING</p>
          <h2 id="explore-title" class="section-title">더 깊이 실험하고 싶다면</h2>
        </div>
      </header>
      <div class="link-tiles">
        <a class="link-tile" href="#/lab" data-preset="robot">
          <span class="link-tile__icon">${icon("flask", 24)}</span>
          <span class="link-tile__eyebrow">CUSTOM LAB</span>
          <strong>커스텀 실험실</strong>
          <span>속도·로봇 변조·에코·톤·음량을 직접 맞추고, 효과 설정만 담은 링크로 친구와 같은 실험을 해 보세요.</span>
          <span class="link-tile__cta">실험실 열기 ${icon("arrow-right", 16)}</span>
        </a>
        <a class="link-tile" href="#/quiz" data-preset="chorus">
          <span class="link-tile__icon">${icon("lightbulb", 24)}</span>
          <span class="link-tile__eyebrow">SOUND QUIZ</span>
          <strong>소리 원리 퀴즈</strong>
          <span>속도와 높이, 필터, 에코, 로봇 진동에 대한 4문항을 풀며 방금 들은 변화의 이유를 확인해요.</span>
          <span class="link-tile__cta">퀴즈 풀기 ${icon("arrow-right", 16)}</span>
        </a>
        <a class="link-tile" href="#/class" data-preset="cave">
          <span class="link-tile__icon">${icon("book", 24)}</span>
          <span class="link-tile__eyebrow">CLASSROOM</span>
          <strong>교사용 수업 카드</strong>
          <span>녹음부터 원리 정리까지 40분 수업 흐름과 관찰 질문을 A4 한 장으로 인쇄해 바로 써요.</span>
          <span class="link-tile__cta">수업 카드 보기 ${icon("arrow-right", 16)}</span>
        </a>
      </div>
    </section>

    <aside class="safety-banner" aria-label="안전하고 바르게 쓰기">
      <span class="safety-banner__icon">${icon("shield", 24)}</span>
      <div>
        <strong>목소리도 개인정보처럼 다뤄요.</strong>
        <p>친구나 가족의 목소리는 꼭 허락을 받고 녹음하세요. 큰 소리로 오래 듣지 말고, 학교 공용 기기에서는 사용 후 <b>새로 녹음</b>으로 메모리 속 클립을 지워 주세요.</p>
      </div>
      <a class="btn btn--ghost btn--small" href="#/help">안전 안내 보기</a>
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
  qs<HTMLButtonElement>(el, "#home-upload-btn").addEventListener("click", () => {
    requestMainFileImport();
  });

  const onDiscard = async (): Promise<void> => {
    const ok = await confirmAction({
      title: "준비된 목소리를 버릴까요?",
      message: "메모리에만 있던 목소리와 변신 결과, 대화 클립이 사라져요. 이미 내려받은 파일은 그대로 남아요.",
      confirmLabel: "버리기",
      cancelLabel: "취소",
      tone: "danger",
    });
    if (!ok) return;
    store.resetClip();
    const slot = el.querySelector<HTMLElement>("[data-resume-slot]");
    if (slot) slot.innerHTML = "";
    showToast("메모리 속 목소리를 버렸어요.", "success");
  };

  const bindDiscard = (): void => {
    el.querySelectorAll<HTMLButtonElement>("[data-discard-clip]").forEach((button) => {
      button.addEventListener("click", () => void onDiscard());
    });
  };
  bindDiscard();

  const onSettings = (event: Event): void => {
    const settings = (event as CustomEvent<Settings>).detail ?? store.settings;
    const limit = el.querySelector<HTMLElement>("#home-record-limit");
    if (limit) limit.textContent = `최대 ${settings.maxRecordSec}초 · 권한은 누를 때만`;
  };
  window.addEventListener(SETTINGS_CHANGED_EVENT, onSettings);

  return {
    el,
    destroy() {
      window.removeEventListener(SETTINGS_CHANGED_EVENT, onSettings);
    },
  };
}
