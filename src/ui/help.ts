import { PRESETS, getPreset } from "../domain/presets";
import { getLanguage, tr } from "../i18n";
import { escapeHtml } from "./dom";
import { icon } from "./icons";
import type { View } from "./view";

function bandDemo(
  title: string,
  lowText: string,
  midText: string,
  highText: string,
  lowKept: boolean,
  midKept: boolean,
  highKept: boolean,
): string {
  const cell = (label: string, kept: boolean): string =>
    `<span class="band-cell ${kept ? "band-cell--kept" : "band-cell--cut"}"><b>${kept ? "통과" : "줄임"}</b>${label}</span>`;
  return `<div class="band-demo"><p class="band-demo__title">${escapeHtml(title)}</p><div class="band-demo__row">${cell(lowText, lowKept)}${cell(midText, midKept)}${cell(highText, highKept)}</div></div>`;
}

export function renderHelpView(): View {
  const el = document.createElement("div");
  el.className = "view help-view";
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

  el.innerHTML = `
    <div class="page-top">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} 홈으로</a>
      <span class="step-tag">SOUND PRINCIPLES</span>
    </div>

    <header class="page-head">
      <p class="eyebrow">소리 원리 도움말</p>
      <h1>${getLanguage() === "en" ? "See the change, not only hear it" : "귀가 아니라 눈으로도<br />변화를 확인해요"}</h1>
      <p>목소리 변신은 마법이 아니라 소리의 파형을 다루는 일이에요. 속도, 진폭, 주파수 대역, 늦게 도착하는 소리—네 가지 재료만 알면 아홉 가지 변신이 모두 설명돼요.</p>
      ${
        getLanguage() === "en"
          ? `<p class="help-lang-note">${icon("info", 15)} ${tr("", "English mode translates the main controls and activity cards. This detailed principle guide remains in Korean for now.")}</p>`
          : ""
      }
    </header>

    <div class="help-layout">
      <div class="help-main">
        <article class="panel help-article" aria-labelledby="help-speed">
          <header class="help-article__head">
            <span class="help-article__num">01</span>
            <div><p class="eyebrow">SPEED &amp; PITCH</p><h2 id="help-speed">빨리 감으면 높아지고, 천천히 돌리면 낮아져요</h2></div>
          </header>
          <p>옛날 테이프 녹음기를 빨리 감으면 목소리가 높고 빠르게 들리고, 천천히 돌리면 낮고 느리게 들려요. 브라우저에서도 재생 속도(<code>playbackRate</code>)를 바꾸면 똑같은 일이 일어나요. <strong>높이만 바꾸는 게 아니라 길이와 말하는 속도도 함께 바뀌어요.</strong></p>
          <div class="tape-demo" aria-label="10초 목소리를 바꿨을 때의 길이 비교">
            <div class="tape-row">
              <span class="tape-row__name">원본</span>
              <div class="tape-row__track"><span class="tape-row__fill tape-row__fill--normal" aria-hidden="true"></span></div>
              <span class="tape-row__value">10.0초</span>
            </div>
            <div class="tape-row" data-preset="chipmunk">
              <span class="tape-row__name">다람쥐 ×${chip.rate.toFixed(2)}</span>
              <div class="tape-row__track"><span class="tape-row__fill" aria-hidden="true"></span></div>
              <span class="tape-row__value">약 ${chipDuration.toFixed(1)}초</span>
            </div>
            <div class="tape-row" data-preset="giant">
              <span class="tape-row__name">거인 ×${giant.rate.toFixed(2)}</span>
              <div class="tape-row__track"><span class="tape-row__fill" aria-hidden="true"></span></div>
              <span class="tape-row__value">약 ${giantDuration.toFixed(1)}초</span>
            </div>
            <p class="tape-demo__note">${icon("info", 15)} 막대 길이는 10초 원본을 기준으로 한 비율이에요. 거인은 길이가 약 ${(1 / giant.rate).toFixed(2)}배로 길어져요.</p>
          </div>
        </article>

        <article class="panel help-article" aria-labelledby="help-filter">
          <header class="help-article__head">
            <span class="help-article__num">02</span>
            <div><p class="eyebrow">FILTERS</p><h2 id="help-filter">필터는 통과할 소리와 줄일 소리를 골라요</h2></div>
          </header>
          <p>사람 목소리에는 낮은 울림부터 높은 공기 소리까지 넓은 주파수가 섞여 있어요. <strong>하이패스</strong>는 기준보다 낮은 소리를 줄이고, <strong>로우패스</strong>는 기준보다 높은 소리를 줄여요. 전화기는 두 필터를 함께 써서 사람 목소리가 잘 들리는 좁은 대역만 남겨요.</p>
          <div class="band-grid">
            ${bandDemo(`다람쥐 · 하이패스 ${chip.highpassHz}Hz`, `${chip.highpassHz}Hz 아래`, `${chip.highpassHz}Hz 이상`, "높은 소리", false, true, true)}
            ${bandDemo(`전화기 · ${phone.highpassHz}~${phone.lowpassHz}Hz`, `${phone.highpassHz}Hz 아래`, `${phone.highpassHz}~${phone.lowpassHz}Hz`, `${phone.lowpassHz}Hz 위`, false, true, false)}
            ${bandDemo(`동굴 · 로우패스 ${cave.lowpassHz}Hz`, "낮은 소리", `${cave.lowpassHz}Hz까지`, `${cave.lowpassHz}Hz 위`, true, true, false)}
            ${bandDemo(`속삭임 · ${whisper.highpassHz}Hz 위주`, `${whisper.highpassHz}Hz 아래`, "중간 대역", `${whisper.lowpassHz}Hz 위`, false, true, false)}
          </div>
          <p class="help-article__foot">전화기가 좁은 대역을 쓰는 까닭은, 말소리를 알아듣는 데 꼭 필요한 주파수가 대략 400~3,200Hz에 모여 있기 때문이에요.</p>
        </article>

        <article class="panel help-article" aria-labelledby="help-robot">
          <header class="help-article__head">
            <span class="help-article__num">03</span>
            <div><p class="eyebrow">AMPLITUDE MODULATION</p><h2 id="help-robot">로봇 목소리는 진폭을 규칙적으로 떨어요</h2></div>
          </header>
          <p>파형의 높낮이를 <strong>진폭</strong>이라고 해요. 진폭을 1초에 ${robot.robotHz}번 규칙적으로 작아졌다 커졌다 하게 만들면, 목소리에 기계가 삐-삐-거리는 듯한 떨림이 섞여요. 로봇 효과는 속도와 높이는 그대로 두고, ${robot.bandpassLowHz}~${robot.bandpassHighHz.toLocaleString("ko-KR")}Hz 중간 대역만 남겨 또렷한 ‘기계 목소리’를 만들어요.</p>
          <div class="am-demo" aria-hidden="true">
            <svg viewBox="0 0 520 120" role="presentation" focusable="false">
              <line x1="20" y1="60" x2="500" y2="60" stroke="var(--line-strong)" stroke-width="1" stroke-dasharray="4 5"/>
              <path d="M20 60 C 35 18, 50 18, 65 60 S 95 102, 110 60 S 140 18, 155 60 S 185 102, 200 60 S 230 18, 245 60 S 275 102, 290 60 S 320 18, 335 60 S 365 102, 380 60 S 410 18, 425 60 S 455 102, 470 60 S 492 25, 500 60" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
              <text x="20" y="112" fill="var(--muted)" font-size="12" font-family="Space Mono, monospace">진폭이 커졌다 작아졌다 반복 → 기계적인 떨림</text>
            </svg>
          </div>
          <p class="help-article__foot">진폭 변조 깊이를 0%로 두면 떨림이 사라지고, 100%에 가까울수록 작아지는 순간이 깊어져요. 원음이 완전히 사라지지는 않도록 바탕 크기를 <code>1 - 깊이/2</code>로 남겨요.</p>
        </article>

        <article class="panel help-article" aria-labelledby="help-echo">
          <header class="help-article__head">
            <span class="help-article__num">04</span>
            <div><p class="eyebrow">ECHO &amp; REVERB</p><h2 id="help-echo">에코는 늦게 도착하는 같은 소리예요</h2></div>
          </header>
          <p>동굴이나 빈 방에서 소리를 지르면 벽에 부딪혀 조금 늦게 돌아와요. 동굴 효과는 원래 소리를 <strong>${cave.echoMs}ms</strong> 늦춘 복사본을 겹치고, 그 복사본의 <strong>${Math.round(cave.echoFeedback * 100)}%</strong>를 다시 되돌려 메아리를 여러 번 만들어요. 되돌림이 클수록 메아리가 오래 남지만, 너무 크면 소리가 무한히 커질 수 있어서 최대 70%로 제한해요.</p>
          <div class="echo-demo" aria-hidden="true">
            <span class="echo-pulse echo-pulse--1"></span>
            <span class="echo-pulse echo-pulse--2"></span>
            <span class="echo-pulse echo-pulse--3"></span>
            <span class="echo-pulse echo-pulse--4"></span>
            <span class="echo-pulse echo-pulse--5"></span>
            <span class="echo-axis">0ms</span><span class="echo-axis echo-axis--mid">${cave.echoMs}ms</span><span class="echo-axis echo-axis--end">${cave.echoMs * 2}ms</span>
          </div>
          <p class="help-article__foot"><strong>리버브</strong>는 메아리 하나하나가 또렷이 구분되지 않을 만큼 촘촘한 반사가 겹치는 것이에요. 우주 효과는 ${space.reverbSec}초짜리 긴 리버브로 소리가 넓게 퍼지는 느낌을 만들어요. 에코·리버브 꼬리는 결과 길이에 포함되니 파형 오른쪽 끝이 길어진 이유를 확인해 보세요.</p>
        </article>

        <article class="panel help-article" aria-labelledby="help-chorus">
          <header class="help-article__head">
            <span class="help-article__num">05</span>
            <div><p class="eyebrow">CHORUS</p><h2 id="help-chorus">합창은 아주 조금 어긋난 세 목소리예요</h2></div>
          </header>
          <p>같은 노래를 여러 명이 부르면 각자 높낮이와 박자가 조금씩 달라 소리가 풍성해져요. 합창 효과는 원래 목소리에 <strong>±${chorus.chorusCents}센트</strong>씩 높고 낮은 두 목소리를 더해 세 겹으로 만들어요. 1센트는 반음의 100분의 1밖에 안 되는 아주 작은 차이라, 말의 리듬은 그대로면서 울림만 두툼해져요.</p>
          <div class="chorus-demo" aria-hidden="true">
            <span>원래 목소리</span><span>+${chorus.chorusCents}센트</span><span>−${chorus.chorusCents}센트</span>
            <div class="chorus-demo__waves"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
          </div>
        </article>

        <article class="panel help-article help-safety" aria-labelledby="help-safety">
          <header class="help-article__head">
            <span class="help-article__num">06</span>
            <div><p class="eyebrow">SAFE &amp; KIND</p><h2 id="help-safety">귀와 마음을 지키며 실험해요</h2></div>
          </header>
          <ul class="safety-list">
            <li>${icon("headphones", 18)} <span><strong>큰 소리로 오래 듣지 않아요.</strong> 이어폰은 볼륨을 낮춰 시작하고, 갑자기 큰 소리가 나지 않게 결과는 -1dBFS 아래로 맞춰요.</span></li>
            <li>${icon("shield", 18)} <span><strong>다른 사람 목소리는 허락을 받고 녹음해요.</strong> 장난이라도 동의 없이 녹음하고 퍼뜨리면 상처가 될 수 있어요.</span></li>
            <li>${icon("lock", 18)} <span><strong>오디오는 이 기기 메모리에만 있어요.</strong> 서버로 보내지 않고 자동 저장하지 않아요. 내려받기를 누른 WAV·PNG만 파일로 남아요.</span></li>
            <li>${icon("trash", 18)} <span><strong>공용 기기에서는 ‘새로 녹음’으로 비워요.</strong> 화면을 닫거나 새로고침해도 메모리 속 클립은 사라져요.</span></li>
            <li>${icon("chat", 18)} <span><strong>사람을 흉내 내 괴롭히는 데 쓰지 않아요.</strong> 이 연구소는 소리의 원리를 알아보고 연극·발표·수업을 돕는 놀이 도구예요.</span></li>
          </ul>
        </article>
      </div>

      <aside class="help-side">
        <section class="panel help-side__panel" aria-labelledby="help-all-presets">
          <header class="panel-head panel-head--stack">
            <div><p class="eyebrow">CHEAT SHEET</p><h2 id="help-all-presets" class="panel-title panel-title--small">아홉 가지 변신 한눈에 보기</h2></div>
          </header>
          <ul class="preset-cheat">
            ${PRESETS.map(
              (preset) => `
              <li data-preset="${preset.id}">
                <span class="preset-cheat__icon">${icon(preset.icon, 19)}</span>
                <div><strong>${escapeHtml(preset.label)}</strong><span>${escapeHtml(preset.description)}</span></div>
              </li>`,
            ).join("")}
          </ul>
        </section>
        <section class="panel help-side__panel help-side__cta" aria-labelledby="help-cta-title">
          <h2 id="help-cta-title" class="panel-title panel-title--small">${icon("lightbulb", 18)} 이해했는지 확인해 볼까요?</h2>
          <p>4문항 소리 원리 퀴즈로 방금 배운 내용을 확인해요. 점수는 저장하지 않아요.</p>
          <a class="btn btn--primary" href="#/quiz">${icon("lightbulb", 18)} 소리 원리 퀴즈 풀기</a>
          <a class="btn btn--secondary" href="#/class">${icon("book", 18)} 교사용 40분 수업 카드</a>
          <a class="btn btn--ghost" href="#/lab">${icon("flask", 18)} 실험실에서 직접 조절하기</a>
        </section>
        <section class="panel help-side__panel" aria-labelledby="help-offline-title">
          <h2 id="help-offline-title" class="panel-title panel-title--small">${icon("download", 18)} 오프라인·설치 안내</h2>
          <ul class="unit-list">
            <li>한 번 방문하면 화면·파일 불러오기·효과 처리·다운로드가 오프라인에서도 동작해요.</li>
            <li>브라우저 주소창의 ‘앱 설치’ 또는 ‘홈 화면에 추가’로 앱처럼 열 수 있어요. 실험실·퀴즈 바로가기도 함께 설치돼요.</li>
            <li>새 버전이 준비되면 화면 아래에 ‘새 버전이 준비됐어요’ 안내가 나타나요. 눌러서 새로고침하면 최신 버전으로 바뀌어요.</li>
            <li>마이크 권한은 브라우저 정책에 따라 오프라인에서 제한될 수 있어요. 파일 불러오기와 효과 처리는 그대로 됩니다.</li>
          </ul>
        </section>
        <section class="panel help-side__panel" aria-labelledby="help-feedback-title">
          <h2 id="help-feedback-title" class="panel-title panel-title--small">${icon("chat", 18)} 선생님·학생 의견</h2>
          <p class="share-note">분석 도구 없이 자발적으로 의견을 받아요. 불편한 점이나 수업 아이디어를 GitHub 이슈에 남겨 주세요. 버튼을 누를 때만 외부로 이동해요.</p>
          <a class="btn btn--secondary btn--small" href="https://github.com/WBmaker2/voice-lab/issues" target="_blank" rel="noopener noreferrer">${icon("chat", 16)} 의견 남기기 (GitHub Issues)</a>
        </section>
        <section class="panel help-side__panel" aria-labelledby="help-unit-title">
          <h2 id="help-unit-title" class="panel-title panel-title--small">${icon("info", 18)} 단위를 알면 더 쉬워요</h2>
          <dl class="unit-list">
            <div><dt>Hz (헤르츠)</dt><dd>1초에 몇 번 진동하는지. 숫자가 클수록 높은 소리예요.</dd></div>
            <div><dt>ms (밀리초)</dt><dd>1,000분의 1초. ${cave.echoMs}ms는 0.28초예요.</dd></div>
            <div><dt>dBFS</dt><dd>디지털 오디오에서 가장 큰 소리를 0dBFS로 둔 기준. -1dBFS는 0.891배 크기예요.</dd></div>
            <div><dt>센트</dt><dd>반음의 100분의 1. ±${chorus.chorusCents}센트는 아주 살짝 어긋난 정도예요.</dd></div>
            <div><dt>rate</dt><dd>재생 속도 배율. 1.70배면 1초 소리가 약 0.59초가 돼요.</dd></div>
          </dl>
        </section>
      </aside>
    </div>

    <p class="help-footnote">${icon("sparkle", 15)} 모든 효과는 최종 출력 전에 리미터(컴프레서)와 피크 정규화를 거쳐 너무 큰 소리가 나지 않도록 맞춰요. 그래도 귀가 불편하면 바로 재생을 멈춰 주세요.</p>
  `;

  return { el, destroy() {} };
}
