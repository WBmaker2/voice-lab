import { PRESETS, getPreset, presetDescription, presetLabel } from "../domain/presets";
import { getLanguage } from "../i18n";
import { escapeHtml } from "./dom";
import { icon } from "./icons";
import type { View } from "./view";

function bandDemo(
  language: "ko" | "en",
  title: string,
  lowText: string,
  midText: string,
  highText: string,
  lowKept: boolean,
  midKept: boolean,
  highKept: boolean,
): string {
  const pass = language === "en" ? "Pass" : "통과";
  const cut = language === "en" ? "Cut" : "줄임";
  const cell = (label: string, kept: boolean): string =>
    `<span class="band-cell ${kept ? "band-cell--kept" : "band-cell--cut"}"><b>${kept ? pass : cut}</b>${label}</span>`;
  return `<div class="band-demo"><p class="band-demo__title">${escapeHtml(title)}</p><div class="band-demo__row">${cell(lowText, lowKept)}${cell(midText, midKept)}${cell(highText, highKept)}</div></div>`;
}

export function renderHelpView(): View {
  const el = document.createElement("div");
  el.className = "view help-view";
  const language = getLanguage();
  const en = language === "en";
  const t = (ko: string, english: string): string => (en ? english : ko);
  const chip = getPreset("chipmunk").params;
  const giant = getPreset("giant").params;
  const robot = getPreset("robot").params;
  const cave = getPreset("cave").params;
  const phone = getPreset("phone").params;
  const space = getPreset("space").params;
  const chorus = getPreset("chorus").params;
  const whisper = getPreset("whisper").params;
  const chipDuration = 10 / chip.rate;
  const giantDuration = 10 / giant.rate;
  const msLabel = `${cave.echoMs}ms`;

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} ${t("홈으로", "Home")}</a>
      <span class="step-tag">SOUND PRINCIPLES</span>
    </div>

    <header class="page-head">
      <p class="eyebrow">${t("소리 원리 도움말", "SOUND PRINCIPLES GUIDE")}</p>
      <h1>${en ? "See the change, not only hear it" : "귀가 아니라 눈으로도<br />변화를 확인해요"}</h1>
      <p>${t(
        "목소리 변신은 마법이 아니라 소리의 파형을 다루는 일이에요. 속도, 진폭, 주파수 대역, 늦게 도착하는 소리—네 가지 재료만 알면 아홉 가지 변신이 모두 설명돼요.",
        "Voice transformation is not magic — it is shaping the waveform of sound. Speed, amplitude, frequency bands and sounds that arrive late: these four ingredients explain all nine effects.",
      )}</p>
    </header>

    <div class="help-layout">
      <div class="help-main">
        <article class="panel help-article" aria-labelledby="help-speed">
          <header class="help-article__head">
            <span class="help-article__num">01</span>
            <div><p class="eyebrow">SPEED &amp; PITCH</p><h2 id="help-speed">${t("빨리 감으면 높아지고, 천천히 돌리면 낮아져요", "Play faster and pitch rises; play slower and it falls")}</h2></div>
          </header>
          <p>${t(
            "옛날 테이프 녹음기를 빨리 감으면 목소리가 높고 빠르게 들리고, 천천히 돌리면 낮고 느리게 들려요. 브라우저에서도 재생 속도(<code>playbackRate</code>)를 바꾸면 똑같은 일이 일어나요. <strong>높이만 바꾸는 게 아니라 길이와 말하는 속도도 함께 바뀌어요.</strong>",
            "On an old tape recorder, fast-forwarding makes a voice higher and faster; slowing it down makes it lower and slower. In the browser, changing the playback rate (<code>playbackRate</code>) does the same thing. <strong>It does not only change pitch: length and speaking speed change together.</strong>",
          )}</p>
          <div class="tape-demo" aria-label="${t("10초 목소리를 바꿨을 때의 길이 비교", "Length comparison for a 10-second voice")}">
            <div class="tape-row">
              <span class="tape-row__name">${t("원본", "Original")}</span>
              <div class="tape-row__track"><span class="tape-row__fill tape-row__fill--normal" aria-hidden="true"></span></div>
              <span class="tape-row__value">${t("10.0초", "10.0s")}</span>
            </div>
            <div class="tape-row" data-preset="chipmunk">
              <span class="tape-row__name">${t("다람쥐", "Chipmunk")} ×${chip.rate.toFixed(2)}</span>
              <div class="tape-row__track"><span class="tape-row__fill" aria-hidden="true"></span></div>
              <span class="tape-row__value">${t(`약 ${chipDuration.toFixed(1)}초`, `about ${chipDuration.toFixed(1)}s`)}</span>
            </div>
            <div class="tape-row" data-preset="giant">
              <span class="tape-row__name">${t("거인", "Giant")} ×${giant.rate.toFixed(2)}</span>
              <div class="tape-row__track"><span class="tape-row__fill" aria-hidden="true"></span></div>
              <span class="tape-row__value">${t(`약 ${giantDuration.toFixed(1)}초`, `about ${giantDuration.toFixed(1)}s`)}</span>
            </div>
            <p class="tape-demo__note">${icon("info", 15)} ${t(
              `막대 길이는 10초 원본을 기준으로 한 비율이에요. 거인은 길이가 약 ${(1 / giant.rate).toFixed(2)}배로 길어져요.`,
              `Bar length is proportional to a 10-second original. Giant becomes about ${(1 / giant.rate).toFixed(2)}× longer.`,
            )}</p>
          </div>
        </article>

        <article class="panel help-article" aria-labelledby="help-filter">
          <header class="help-article__head">
            <span class="help-article__num">02</span>
            <div><p class="eyebrow">FILTERS</p><h2 id="help-filter">${t("필터는 통과할 소리와 줄일 소리를 골라요", "Filters choose which sounds pass and which are reduced")}</h2></div>
          </header>
          <p>${t(
            "사람 목소리에는 낮은 울림부터 높은 공기 소리까지 넓은 주파수가 섞여 있어요. <strong>하이패스</strong>는 기준보다 낮은 소리를 줄이고, <strong>로우패스</strong>는 기준보다 높은 소리를 줄여요. 전화기는 두 필터를 함께 써서 사람 목소리가 잘 들리는 좁은 대역만 남겨요.",
            "A human voice mixes frequencies from low rumble to high airiness. A <strong>high-pass</strong> filter reduces sounds below its cutoff; a <strong>low-pass</strong> filter reduces sounds above its cutoff. The phone uses both to keep only the narrow band where speech is easiest to understand.",
          )}</p>
          <div class="band-grid">
            ${bandDemo(language, t(`다람쥐 · 하이패스 ${chip.highpassHz}Hz`, `Chipmunk · high-pass ${chip.highpassHz}Hz`), t(`${chip.highpassHz}Hz 아래`, `below ${chip.highpassHz}Hz`), t(`${chip.highpassHz}Hz 이상`, `${chip.highpassHz}Hz and above`), t("높은 소리", "high sounds"), false, true, true)}
            ${bandDemo(language, t(`전화기 · ${phone.highpassHz}~${phone.lowpassHz}Hz`, `Phone · ${phone.highpassHz}–${phone.lowpassHz}Hz`), t(`${phone.highpassHz}Hz 아래`, `below ${phone.highpassHz}Hz`), `${phone.highpassHz}–${phone.lowpassHz}Hz`, t(`${phone.lowpassHz}Hz 위`, `above ${phone.lowpassHz}Hz`), false, true, false)}
            ${bandDemo(language, t(`동굴 · 로우패스 ${cave.lowpassHz}Hz`, `Cave · low-pass ${cave.lowpassHz}Hz`), t("낮은 소리", "low sounds"), t(`${cave.lowpassHz}Hz까지`, `up to ${cave.lowpassHz}Hz`), t(`${cave.lowpassHz}Hz 위`, `above ${cave.lowpassHz}Hz`), true, true, false)}
            ${bandDemo(language, t(`속삭임 · 하이패스 ${whisper.highpassHz}Hz 위주`, `Whisper · mostly above ${whisper.highpassHz}Hz`), t(`${whisper.highpassHz}Hz 아래`, `below ${whisper.highpassHz}Hz`), t("중간 대역", "middle band"), t(`${whisper.lowpassHz}Hz 위`, `above ${whisper.lowpassHz}Hz`), false, true, false)}
          </div>
          <p class="help-article__foot">${t(
            "전화기가 좁은 대역을 쓰는 까닭은, 말소리를 알아듣는 데 꼭 필요한 주파수가 대략 400~3,200Hz에 모여 있기 때문이에요.",
            "Phones use a narrow band because the frequencies essential for understanding speech cluster around 400–3,200Hz.",
          )}</p>
        </article>

        <article class="panel help-article" aria-labelledby="help-robot">
          <header class="help-article__head">
            <span class="help-article__num">03</span>
            <div><p class="eyebrow">AMPLITUDE MODULATION</p><h2 id="help-robot">${t("로봇 목소리는 진폭을 규칙적으로 떨어요", "A robot voice trembles its amplitude regularly")}</h2></div>
          </header>
          <p>${t(
            `파형의 높낮이를 <strong>진폭</strong>이라고 해요. 진폭을 1초에 ${robot.robotHz}번 규칙적으로 작아졌다 커졌다 하게 만들면, 목소리에 기계가 삐-삐-거리는 듯한 떨림이 섞여요. 로봇 효과는 속도와 높이는 그대로 두고, ${robot.bandpassLowHz}~${robot.bandpassHighHz.toLocaleString("ko-KR")}Hz 중간 대역만 남겨 또렷한 ‘기계 목소리’를 만들어요.`,
            `The height of a waveform is its <strong>amplitude</strong>. Making the amplitude shrink and grow ${robot.robotHz} times per second adds a mechanical, beeping wobble to the voice. Robot keeps speed and pitch the same and keeps only the ${robot.bandpassLowHz}–${robot.bandpassHighHz.toLocaleString("en-US")}Hz middle band for a clear “machine voice”.`,
          )}</p>
          <div class="am-demo" aria-hidden="true">
            <svg viewBox="0 0 520 120" role="presentation" focusable="false">
              <line x1="20" y1="60" x2="500" y2="60" stroke="var(--line-strong)" stroke-width="1" stroke-dasharray="4 5"/>
              <path d="M20 60 C 35 18, 50 18, 65 60 S 95 102, 110 60 S 140 18, 155 60 S 185 102, 200 60 S 230 18, 245 60 S 275 102, 290 60 S 320 18, 335 60 S 365 102, 380 60 S 410 18, 425 60 S 455 102, 470 60 S 492 25, 500 60" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
              <text x="20" y="112" fill="var(--muted)" font-size="12" font-family="Space Mono, monospace">${t("진폭이 커졌다 작아졌다 반복 → 기계적인 떨림", "Amplitude grows and shrinks repeatedly → mechanical wobble")}</text>
            </svg>
          </div>
          <p class="help-article__foot">${t(
            "진폭 변조 깊이를 0%로 두면 떨림이 사라지고, 100%에 가까울수록 작아지는 순간이 깊어져요. 원음이 완전히 사라지지는 않도록 바탕 크기를 <code>1 - 깊이/2</code>로 남겨요.",
            "At 0% modulation depth the wobble disappears; closer to 100% the quiet moments get deeper. The base level stays at <code>1 - depth/2</code> so the original voice never fully disappears.",
          )}</p>
        </article>

        <article class="panel help-article" aria-labelledby="help-echo">
          <header class="help-article__head">
            <span class="help-article__num">04</span>
            <div><p class="eyebrow">ECHO &amp; REVERB</p><h2 id="help-echo">${t("에코는 늦게 도착하는 같은 소리예요", "Echo is the same sound arriving late")}</h2></div>
          </header>
          <p>${t(
            `동굴이나 빈 방에서 소리를 지르면 벽에 부딪혀 조금 늦게 돌아와요. 동굴 효과는 원래 소리를 <strong>${msLabel}</strong> 늦춘 복사본을 겹치고, 그 복사본의 <strong>${Math.round(cave.echoFeedback * 100)}%</strong>를 다시 되돌려 메아리를 여러 번 만들어요. 되돌림이 클수록 메아리가 오래 남지만, 너무 크면 소리가 무한히 커질 수 있어서 최대 70%로 제한해요.`,
            `Shout in a cave or an empty room and the sound bounces off walls and returns a little later. Cave overlaps a copy delayed by <strong>${msLabel}</strong> and feeds <strong>${Math.round(cave.echoFeedback * 100)}%</strong> of that copy back to create repeated echoes. More feedback makes echoes linger, but too much could grow forever, so it is capped at 70%.`,
          )}</p>
          <div class="echo-demo" aria-hidden="true">
            <span class="echo-pulse echo-pulse--1"></span>
            <span class="echo-pulse echo-pulse--2"></span>
            <span class="echo-pulse echo-pulse--3"></span>
            <span class="echo-pulse echo-pulse--4"></span>
            <span class="echo-pulse echo-pulse--5"></span>
            <span class="echo-axis">0ms</span><span class="echo-axis echo-axis--mid">${cave.echoMs}ms</span><span class="echo-axis echo-axis--end">${cave.echoMs * 2}ms</span>
          </div>
          <p class="help-article__foot">${t(
            `<strong>리버브</strong>는 메아리 하나하나가 또렷이 구분되지 않을 만큼 촘촘한 반사가 겹치는 것이에요. 우주 효과는 ${space.reverbSec}초짜리 긴 리버브로 소리가 넓게 퍼지는 느낌을 만들어요. 에코·리버브 꼬리는 결과 길이에 포함되니 파형 오른쪽 끝이 길어진 이유를 확인해 보세요.`,
            `<strong>Reverb</strong> is dense overlapping reflections so close together that individual echoes cannot be separated. Space uses a ${space.reverbSec}-second reverb to make sound feel wide and spacious. Echo and reverb tails are included in the result length, so check the right end of the waveform to see why it got longer.`,
          )}</p>
        </article>

        <article class="panel help-article" aria-labelledby="help-chorus">
          <header class="help-article__head">
            <span class="help-article__num">05</span>
            <div><p class="eyebrow">CHORUS</p><h2 id="help-chorus">${t("합창은 아주 조금 어긋난 세 목소리예요", "Chorus is three voices slightly out of tune with each other")}</h2></div>
          </header>
          <p>${t(
            `같은 노래를 여러 명이 부르면 각자 높낮이와 박자가 조금씩 달라 소리가 풍성해져요. 합창 효과는 원래 목소리에 <strong>±${chorus.chorusCents}센트</strong>씩 높고 낮은 두 목소리를 더해 세 겹으로 만들어요. 1센트는 반음의 100분의 1밖에 안 되는 아주 작은 차이라, 말의 리듬은 그대로면서 울림만 두툼해져요.`,
            `When several people sing the same song, small differences in pitch and timing make the sound richer. Chorus adds two voices shifted by <strong>±${chorus.chorusCents} cents</strong> above and below the original, making three layers. One cent is just 1/100 of a semitone — a tiny shift that keeps the rhythm of speech while thickening the resonance.`,
          )}</p>
          <div class="chorus-demo" aria-hidden="true">
            <span>${t("원래 목소리", "Original voice")}</span><span>+${chorus.chorusCents}${t("센트", " cents")}</span><span>−${chorus.chorusCents}${t("센트", " cents")}</span>
            <div class="chorus-demo__waves"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
          </div>
        </article>

        <article class="panel help-article help-safety" aria-labelledby="help-safety">
          <header class="help-article__head">
            <span class="help-article__num">06</span>
            <div><p class="eyebrow">SAFE &amp; KIND</p><h2 id="help-safety">${t("귀와 마음을 지키며 실험해요", "Experiment with care for ears and feelings")}</h2></div>
          </header>
          <ul class="safety-list">
            <li>${icon("headphones", 18)} <span>${t("<strong>큰 소리로 오래 듣지 않아요.</strong> 이어폰은 볼륨을 낮춰 시작하고, 갑자기 큰 소리가 나지 않게 결과는 -1dBFS 아래로 맞춰요.", "<strong>Do not listen loudly for long.</strong> Start earphones at low volume; results stay below -1dBFS peak so sudden loud sounds are avoided.")}</span></li>
            <li>${icon("shield", 18)} <span>${t("<strong>다른 사람 목소리는 허락을 받고 녹음해요.</strong> 장난이라도 동의 없이 녹음하고 퍼뜨리면 상처가 될 수 있어요.", "<strong>Ask permission before recording another person's voice.</strong> Recording and sharing without consent can hurt, even as a joke.")}</span></li>
            <li>${icon("lock", 18)} <span>${t("<strong>오디오는 이 기기 메모리에만 있어요.</strong> 서버로 보내지 않고 자동 저장하지 않아요. 내려받기를 누른 WAV·PNG만 파일로 남아요.", "<strong>Audio lives only in this device's memory.</strong> Nothing is uploaded or saved automatically; only WAV/PNG files you download remain.")}</span></li>
            <li>${icon("trash", 18)} <span>${t("<strong>공용 기기에서는 ‘새로 녹음’으로 비워요.</strong> 화면을 닫거나 새로고침해도 메모리 속 클립은 사라져요.", "<strong>On shared devices, clear clips with New recording.</strong> Clips also disappear when you close or refresh the page.")}</span></li>
            <li>${icon("chat", 18)} <span>${t("<strong>사람을 흉내 내 괴롭히는 데 쓰지 않아요.</strong> 이 연구소는 소리의 원리를 알아보고 연극·발표·수업을 돕는 놀이 도구예요.", "<strong>Never use voices to imitate or bully people.</strong> Voice Lab is a playful tool for understanding sound in drama, presentations and class.")}</span></li>
          </ul>
        </article>
      </div>

      <aside class="help-side">
        <section class="panel help-side__panel" aria-labelledby="help-all-presets">
          <header class="panel-head panel-head--stack">
            <div><p class="eyebrow">CHEAT SHEET</p><h2 id="help-all-presets" class="panel-title panel-title--small">${t("아홉 가지 변신 한눈에 보기", "All nine voices at a glance")}</h2></div>
          </header>
          <ul class="preset-cheat">
            ${PRESETS.map(
              (preset) => `
              <li data-preset="${preset.id}">
                <span class="preset-cheat__icon">${icon(preset.icon, 19)}</span>
                <div><strong>${escapeHtml(presetLabel(preset, language))}</strong><span>${escapeHtml(presetDescription(preset, language))}</span></div>
              </li>`,
            ).join("")}
          </ul>
        </section>
        <section class="panel help-side__panel help-side__cta" aria-labelledby="help-cta-title">
          <h2 id="help-cta-title" class="panel-title panel-title--small">${icon("lightbulb", 18)} ${t("이해했는지 확인해 볼까요?", "Ready to check what you learned?")}</h2>
          <p>${t("4문항 소리 원리 퀴즈로 방금 배운 내용을 확인해요. 점수는 저장하지 않아요.", "Four Sound Quiz questions check the ideas you just read. Scores are not stored.")}</p>
          <a class="btn btn--primary" href="#/quiz">${icon("lightbulb", 18)} ${t("소리 원리 퀴즈 풀기", "Take the Sound Quiz")}</a>
          <a class="btn btn--secondary" href="#/class">${icon("book", 18)} ${t("교사용 수업 카드", "Teacher lesson card")}</a>
          <a class="btn btn--ghost" href="#/lab">${icon("flask", 18)} ${t("실험실에서 직접 조절하기", "Adjust sounds in the Lab")}</a>
        </section>
        <section class="panel help-side__panel" aria-labelledby="help-offline-title">
          <h2 id="help-offline-title" class="panel-title panel-title--small">${icon("download", 18)} ${t("오프라인·설치 안내", "Offline & install guide")}</h2>
          <ul class="unit-list">
            <li>${t("한 번 방문하면 화면·파일 불러오기·효과 처리·다운로드가 오프라인에서도 동작해요.", "After one visit, screens, file loading, effects and downloads work offline.")}</li>
            <li>${t("브라우저 주소창의 ‘앱 설치’ 또는 ‘홈 화면에 추가’로 앱처럼 열 수 있어요. 실험실·퀴즈 바로가기도 함께 설치돼요.", "Use Install app in the address bar or Add to Home Screen to open it like an app. Lab and Quiz shortcuts are included.")}</li>
            <li>${t("새 버전이 준비되면 화면 아래에 ‘새 버전이 준비됐어요’ 안내가 나타나요. 눌러서 새로고침하면 최신 버전으로 바뀌어요.", "When a new version is ready, a banner appears saying a new version is ready. Press Refresh to switch to the latest version.")}</li>
            <li>${t("마이크 권한은 브라우저 정책에 따라 오프라인에서 제한될 수 있어요. 파일 불러오기와 효과 처리는 그대로 됩니다.", "Microphone permission may be limited offline by browser policy. File loading and effects still work.")}</li>
          </ul>
          <p class="share-note">${t("수업 설치 안내·권한 문제 해결·모둠 활동지·학부모 안내를 한 파일로 인쇄할 수 있어요.", "Print the install guide, troubleshooting, group worksheet and parent privacy note from one file.")}</p>
          <a class="btn btn--secondary btn--small" href="./teacher-kit.html" target="_blank" rel="noopener">${icon("print", 16)} ${t("교사용 배포 키트 (인쇄용)", "Teacher kit (printable)")}</a>
        </section>
        <section class="panel help-side__panel" aria-labelledby="help-feedback-title">
          <h2 id="help-feedback-title" class="panel-title panel-title--small">${icon("chat", 18)} ${t("선생님·학생 의견", "Teacher & student feedback")}</h2>
          <p class="share-note">${t("분석 도구 없이 자발적으로 의견을 받아요. 불편한 점이나 수업 아이디어를 GitHub 이슈에 남겨 주세요. 버튼을 누를 때만 외부로 이동해요.", "We collect feedback voluntarily without analytics. Share a problem or lesson idea on GitHub Issues. The link opens externally only when you click it.")}</p>
          <a class="btn btn--secondary btn--small" href="https://github.com/WBmaker2/voice-lab/issues" target="_blank" rel="noopener noreferrer">${icon("chat", 16)} ${t("의견 남기기 (GitHub Issues)", "Send feedback (GitHub Issues)")}</a>
        </section>
        <section class="panel help-side__panel" aria-labelledby="help-unit-title">
          <h2 id="help-unit-title" class="panel-title panel-title--small">${icon("info", 18)} ${t("단위를 알면 더 쉬워요", "Units made simple")}</h2>
          <dl class="unit-list">
            <div><dt>Hz ${t("(헤르츠)", "(hertz)")}</dt><dd>${t("1초에 몇 번 진동하는지. 숫자가 클수록 높은 소리예요.", "How many vibrations per second. Larger numbers mean higher sound.")}</dd></div>
            <div><dt>ms ${t("(밀리초)", "(milliseconds)")}</dt><dd>${t(`1,000분의 1초. ${msLabel}는 ${(cave.echoMs / 1000).toFixed(2)}초예요.`, `1/1,000 of a second. ${msLabel} is ${(cave.echoMs / 1000).toFixed(2)} seconds.`)}</dd></div>
            <div><dt>dBFS</dt><dd>${t("디지털 오디오에서 가장 큰 소리를 0dBFS로 둔 기준. -1dBFS는 0.891배 크기예요.", "A reference where the loudest digital audio is 0dBFS. -1dBFS is 0.891× amplitude.")}</dd></div>
            <div><dt>${t("센트", "cents")}</dt><dd>${t(`반음의 100분의 1. ±${chorus.chorusCents}센트는 아주 살짝 어긋난 정도예요.`, `1/100 of a semitone. ±${chorus.chorusCents} cents is a very slight detune.`)}</dd></div>
            <div><dt>rate</dt><dd>${t("재생 속도 배율. 1.70배면 1초 소리가 약 0.59초가 돼요.", "Playback speed multiplier. At 1.70× a 1-second sound becomes about 0.59 seconds.")}</dd></div>
          </dl>
        </section>
      </aside>
    </div>

    <p class="help-footnote">${icon("sparkle", 15)} ${t(
      "모든 효과는 최종 출력 전에 리미터(컴프레서)와 피크 정규화를 거쳐 너무 큰 소리가 나지 않도록 맞춰요. 그래도 귀가 불편하면 바로 재생을 멈춰 주세요.",
      "Every effect passes through a limiter (compressor) and peak normalisation before the final output so it never gets too loud. If it still feels uncomfortable, stop playback right away.",
    )}</p>
  `;

  return { el, destroy() {} };
}
