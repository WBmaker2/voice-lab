import { getPreset } from "../domain/presets";
import { qs } from "./dom";
import { brandMark, icon } from "./icons";
import type { View } from "./view";

export function renderClassView(): View {
  const el = document.createElement("div");
  el.className = "view class-view";
  const chip = getPreset("chipmunk").params;
  const giant = getPreset("giant").params;
  const robot = getPreset("robot").params;

  el.innerHTML = `
    <div class="page-top no-print">
      <a class="crumb" href="#/home">${icon("arrow-left", 16)} 홈으로</a>
      <span class="step-tag">TEACHER GUIDE · A4 1 PAGE</span>
    </div>

    <header class="page-head no-print">
      <p class="eyebrow">교사용 수업 카드</p>
      <h1>40분 동안 목소리로 과학하기</h1>
      <p>과학·음악·연극·영어 수업 어디에나 붙여 쓸 수 있는 한 차시 활동이에요. 인쇄하면 A4 한 장에 수업 흐름과 관찰 질문이 모두 들어가요.</p>
      <div class="class-toolbar">
        <button type="button" class="btn btn--primary" id="class-print">${icon("print", 19)} 수업 카드 인쇄 (A4 1장)</button>
        <a class="btn btn--secondary" href="#/quiz">${icon("lightbulb", 18)} 퀴즈 미리 보기</a>
        <a class="btn btn--ghost" href="#/help">${icon("help", 18)} 교사용 소리 원리</a>
      </div>
      <p class="field-hint no-print">인쇄 대화상자에서 ‘배경 그래픽’을 끄면 잉크를 아낄 수 있어요. 화면의 종이 미리보기는 실제 A4 비율과 비슷하게 보여요.</p>
    </header>

    <article class="print-sheet" id="print-sheet" aria-label="목소리 변신 연구소 40분 수업 카드">
      <header class="sheet-head">
        <div class="sheet-brand">${brandMark(34)}<div><strong>목소리 변신 연구소</strong><span>VOICE LAB · 40분 수업 카드</span></div></div>
        <div class="sheet-meta"><span>대상</span> 초·중·고 / 과학·음악·연극·영어 <span class="sheet-meta__sep">|</span> <span>준비</span> 태블릿·노트북·이어폰(선택)</div>
      </header>

      <div class="sheet-title">
        <p class="sheet-kicker">탐구 주제</p>
        <h1>내 목소리가 달라졌어요 — 소리의 높이·길이·울림 탐구</h1>
        <p class="sheet-goal"><strong>배움 목표</strong> ① 재생 속도를 바꾸면 높이와 길이가 함께 변함을 설명한다. ② 필터·진폭 변조·에코가 파형을 어떻게 바꾸는지 관찰한다. ③ 소리를 안전하고 바르게 다루는 태도를 기른다.</p>
      </div>

      <section class="sheet-section" aria-labelledby="sheet-flow-title">
        <h2 id="sheet-flow-title"><span>01</span> 40분 수업 흐름</h2>
        <ol class="flow-list">
          <li>
            <span class="flow-time">0–5분</span>
            <div class="flow-body"><strong>들어가기 · 소리도 ‘모양’이 있어요</strong><p>짧은 문장을 말하게 하고, 소리 없이 파형만 보고 무엇이 다른지 짝과 이야기한다. “오늘은 이 파형을 내 손으로 바꿔 봅니다.”</p></div>
          </li>
          <li>
            <span class="flow-time">5–12분</span>
            <div class="flow-body"><strong>녹음 · 내 목소리 준비</strong><p>“안녕, 나는 ○○이고 오늘은 목소리 실험을 해.” 같은 3~5초 문장을 녹음한다. <b>녹음 시작</b>을 누를 때만 마이크 권한을 묻고, 최대 10초에서 자동으로 멈춘다. 마이크가 없으면 <b>오디오 파일 불러오기</b>로 대체한다.</p></div>
          </li>
          <li>
            <span class="flow-time">12–22분</span>
            <div class="flow-body"><strong>프리셋 비교 · 다람쥐 vs 거인</strong><p><b>다람쥐(×${chip.rate.toFixed(2)})</b>와 <b>거인(×${giant.rate.toFixed(2)})</b>을 차례로 적용하고, 원본과 변신을 번갈아 듣는다. 파형의 길이와 높이, 소리의 높낮이를 표에 적는다. “빠르게 하면 높이만 바뀔까, 길이도 바뀔까?”</p></div>
          </li>
          <li>
            <span class="flow-time">22–32분</span>
            <div class="flow-body"><strong>실험실 탐구 · 한 번에 하나만 바꾸기</strong><p>모둠별로 변인을 하나씩 맡는다: 속도/높이, 로봇 변조(${robot.robotHz}Hz), 에코 양·시간, 톤(저음↔고음), 음량. 바꾼 값과 파형의 변화를 기록하고, <b>공유 링크</b>로 같은 설정을 친구에게 전해 서로의 목소리로 비교한다.</p></div>
          </li>
          <li>
            <span class="flow-time">32–38분</span>
            <div class="flow-body"><strong>원리 정리 · 퀴즈와 설명 만들기</strong><p><b>소리 원리 퀴즈</b> 4문항을 풀고, 모둠별로 한 가지 효과를 골라 “우리는 ○○을 ○○만큼 바꿨더니 파형이 ○○해졌다” 문장으로 설명한다. 로봇은 진폭(파형 높이)이 규칙적으로 떨린다는 점을 짚어 준다.</p></div>
          </li>
          <li>
            <span class="flow-time">38–40분</span>
            <div class="flow-body"><strong>저장과 정리 · 허락과 안전</strong><p>원하는 학생만 <b>WAV 내려받기</b>로 저장한다. 클립은 메모리에만 있으므로 공용 기기에서는 <b>새로 녹음</b>으로 비운다. 친구 목소리는 허락받고, 큰 소리로 오래 듣지 않는다.</p></div>
          </li>
        </ol>
      </section>

      <div class="sheet-lower">
        <section class="sheet-section sheet-questions" aria-labelledby="sheet-q-title">
          <h2 id="sheet-q-title"><span>02</span> 관찰 질문</h2>
          <ol class="question-list">
            <li><strong>속도/높이를 바꾸면</strong> 파형의 길이와 소리의 높낮이는 각각 어떻게 달라지나요?</li>
            <li><strong>로봇 효과</strong>에서 파형의 진폭(높이)은 어떤 규칙으로 변하나요? ${robot.robotHz}Hz는 1초에 몇 번 떨린다는 뜻인가요?</li>
            <li><strong>에코 시간을 길게</strong> 하면 파형의 오른쪽 끝은 어떻게 달라지나요? 에코 양을 0%로 하면 왜 꼬리가 사라질까요?</li>
            <li><strong>같은 공유 링크</strong>를 친구가 열어 자기 목소리로 적용하면, 왜 서로 다른 소리가 날까요?</li>
          </ol>
        </section>

        <section class="sheet-section sheet-notes" aria-labelledby="sheet-note-title">
          <h2 id="sheet-note-title"><span>03</span> 교사 메모</h2>
          <ul class="note-list">
            <li><b>준비물</b> 최신 Chrome·Edge·Safari·Firefox. 마이크는 HTTPS에서만 열려요. 권한을 거부하거나 마이크가 없으면 파일 불러오기로 같은 활동이 가능해요.</li>
            <li><b>개인정보</b> 계정·회원가입이 없고 녹음은 서버로 전송되지 않아요. 새로고침하면 클립이 사라지고, 내려받은 파일만 기기에 남아요.</li>
            <li><b>평가 팁</b> “빠르게 하면 높이만 바뀐다”는 오개념을 다룰 때 파형의 가로 길이를 함께 짚어 주세요. 결과 카드의 길이 변화(예: ×${chip.rate.toFixed(2)} → 약 ${(1 / chip.rate).toFixed(2)}배)를 근거로 말하게 합니다.</li>
            <li><b>안전·동의</b> 타인의 목소리는 반드시 허락을 받고, 놀리거나 괴롭히는 용도로 쓰지 않아요. 이어폰 볼륨은 낮게 시작해요.</li>
          </ul>
        </section>
      </div>

      <footer class="sheet-foot">
        <span>녹음 → 프리셋 비교 → 실험실 → 원리 정리 · 수업 중 언제든 <b>소리 원리</b>와 <b>퀴즈</b>를 함께 열 수 있어요.</span>
        <span>목소리 변신 연구소 · Voice Lab</span>
      </footer>
    </article>
  `;

  qs<HTMLButtonElement>(el, "#class-print").addEventListener("click", () => {
    window.print();
  });

  return { el, destroy() {} };
}
