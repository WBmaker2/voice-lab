# 목소리 변신 연구소 구현계획

| 항목 | 내용 |
| --- | --- |
| 기준 문서 | `docs/design/voice-lab.md` (v0.1) |
| 작성일 | 2026-12-28 |
| 구현 범위 | MVP(Phase 1~3) + 확장 기능(설계 문서의 Phase 4) 전체 |
| 기술 스택 | Vite + TypeScript + Vanilla DOM/CSS, Web Audio API, Canvas 2D, Vitest, PWA |
| 원칙 | 서버·외부 API·AI·외부 런타임 요청 0건, 오디오는 메모리에만, 마이크는 사용자 클릭 때만 |

> 진행 상태: 2026-12-28 기준 7단계 구현과 단위 테스트·브라우저 점검을 마쳤습니다. 실제 변경 내역은 `docs/UPDATELOG.md`, 실행 방법은 `README.md`를 참고하세요.

---

## 1. 구현 목표와 범위

설계 문서의 기능 요구사항을 모두 구현한다. 선택 사항으로 표시된 확장 기능도 이번 구현에 포함한다.

### 1.1 MVP

1. 홈: 서비스 소개, 녹음 시작, 오디오 파일 불러오기, 프리셋 카드, 소리 원리·안전 안내
2. 녹음: 클릭 시에만 마이크 권한 요청, 10초(또는 5초) 타이머·진행 막대, 입력 레벨 미터, 자동/수동 정지, 트랙 즉시 해제, 실패 이유와 대안 안내
3. 파일 불러오기: 20MB 이하 로컬 오디오 디코딩, 모노 44.1kHz 변환, 길이 자르기, 피크 정규화, 무음·짧은 클립 안내
4. 변신: 5개 기본 프리셋, `OfflineAudioContext` 렌더, 자동 재생 없음, A/B·연속 재생, 파형 비교, 프리셋별 원리 카드와 파라미터 요약
5. 저장: 16-bit PCM 모노 44.1kHz WAV 직접 인코딩, `voice-lab_{preset}_{YYYYMMDD_HHMM}.wav` 다운로드
6. 다시 하기: 새로 녹음(기존 클립 폐기 확인), 다른 효과 적용(결과만 초기화)
7. 설정: 최대 녹음 길이(5/10초), 재생 볼륨(기본 70%), 모션 줄이기, 테마(밝게/어둡게), 데이터 안내, 설정 초기화. 설정만 `localStorage`에 저장
8. 도움말: 소리 원리, 안전·동의 안내, 수업·퀴즈 연결
9. PWA: 첫 방문 후 오프라인에서 UI·파일 불러오기·효과 처리·다운로드 동작, 런타임 외부 요청 0건
10. 접근성: 시맨틱 HTML, 키보드 조작, 48px 터치 대상, 포커스 링, `aria-live`, 320px·200% 확대 대응, 모션 줄이기, 다크 테마 대비 4.5:1 이상

### 1.2 확장 기능

1. 커스텀 실험실: 속도/높이, 로봇 변조, 에코 양·시간, 톤, 음량 조절, 값 초기화, 프리셋 불러오기, 최근 설정 기억
2. 프리셋 코드 공유: 효과 파라미터만 `#fx=...` 해시에 담기, 버전·범위 검증, 잘못된 코드 안내
3. 소리 원리 퀴즈: 4문항, 선택 즉시 정오답과 해설, 점수는 저장하지 않음
4. 교사용 수업 카드: 40분 흐름과 관찰 질문, A4 1장 인쇄 전용 스타일
5. 효과 4종 추가: 우주(긴 리버브), 욕실(짧은 반사), 합창(디튠 3성), 속삭임(하이패스 + 게인)
6. 두 목소리 이어 붙이기: 클립 A·B에 각각 효과를 적용해 대화 장면으로 합치기(최대 20초), WAV 저장
7. 파형 비교 카드 PNG 저장
8. 업데이트 내역 모달: `docs/UPDATELOG.md` 내용을 앱 안에서 날짜별로 표시

---

## 2. 설계 문서 해석과 주요 결정

### 2.1 효과 파라미터 확장 (기본 10개 + 확장 6개)

설계 문서 §4.2는 로봇에 밴드패스 500~2,800Hz를 명시하지만 §6.1 표의 로봇 행은 `highpass=0, lowpass=0`이다. 또 확장 효과의 리버브·합창을 표현할 필드가 없다. 두 내용을 모두 만족시키기 위해 `EffectParams`에 다음 6개 필드를 **기본값 0(꺼짐)** 으로 추가한다.

| 필드 | 범위 | 용도 |
| --- | --- | --- |
| `reverbMix` | 0~1 | 리버브(잔향) 섞는 양 |
| `reverbSec` | 0.2~4.0 | 리버브 꼬리 길이(초) |
| `chorusMix` | 0~1 | 디튠 보조 성부 2개의 크기 |
| `chorusCents` | 0~40 | 보조 성부의 디튠(센트) |
| `bandpassLowHz` | 0 또는 80~1200 | 밴드패스 아래 경계(로봇 500Hz) |
| `bandpassHighHz` | 0 또는 500~12000 | 밴드패스 위 경계(로봇 2,800Hz) |

- 기본 10개 필드의 이름·범위·프리셋 값은 설계 문서 표와 똑같이 유지한다.
- `bandpassLowHz`·`bandpassHighHz`는 둘 다 0이 아니고 `low < high`일 때만 하이패스+로우패스 직렬로 적용한다.
- 표에 없는 값은 `clampParams`에서 무시하고 기본값을 채운다.

### 2.2 음량(volume)과 -1dBFS 규칙

- 클립 준비 단계: 피크를 -1dBFS(0.891)로 **정규화**한다(작은 소리도 키운다).
- 효과 렌더 단계: 음량 100% 기준으로 렌더한 뒤 피크를 -1dBFS로 정규화한다. 그다음 `volume`을 곱한다.
- 따라서 프리셋끼리 음량이 균형을 이루고, 커스텀 실험실의 음량 슬라이더는 실제로 출력 크기를 바꾼다. 출력 피크는 항상 -1dBFS 이하이며 리미터(컴프레서)와 정규화로 클리핑을 막는다.
- 결과 피크가 0.001 미만이면 "소리가 너무 작아요" 안내를 표시한다(다운로드는 막지 않음).

### 2.3 길이 계산과 꼬리(tail)

- 기본 길이는 `원본 길이 ÷ rate`다. 다람쥐는 짧아지고 거인은 길어진다.
- 합창은 가장 느린 보조 성부(`rate × 2^(-cents/1200)`) 기준으로 길이를 잡는다.
- 에코·리버브가 켜져 있으면 들리는 꼬리 길이만큼 렌더 버퍼를 늘린다. 파형 비교와 결과 길이 표시에도 이 길이를 그대로 보여 준다(숨기지 않는다).
- 계산식은 `domain/effect-plan.ts`의 순수 함수로 분리해 단위 테스트한다.

### 2.4 공유 코드 형식

- 형식: `#fx=1.<rate>.<robotMix>.<robotHz>.<echoMix>.<echoMs>.<echoFeedback>.<highpassHz>.<lowpassHz>.<drive>.<volume>.<reverbMix>.<reverbSec>.<chorusMix>.<chorusCents>.<bandpassLowHz>.<bandpassHighHz>`
- 점(`.`)이 구분자이므로 각 값은 **고정 소수점 정수**로 담는다. 예: `rate ×100`(1.70 → 170), `robotMix/echoMix/echoFeedback/volume/reverbMix/chorusMix ×100`, `drive ×10`, `reverbSec ×100`, 나머지는 정수. 이렇게 하면 `#fx=1.170.0.45.0.200.0.180.0.0.100...`처럼 설계 문서의 점 구분 형식을 유지하면서 소수점 충돌 없이 왕복 변환할 수 있다.
- 버전 토큰 `1` 뒤에 16개 정수 토큰이 정확히 있어야 하며, 하나라도 빠지거나 정수가 아니거나 범위를 벗어나면 `null`로 거절한다. 오디오·파일명·메모·제목은 담지 않는다.
- 라우터는 `#/...` 대신 `#fx=...`로 시작하는 해시를 만나면 코드를 검증해 실험실 화면으로 보낸다. 유효하면 값을 불러오고, 잘못되면 기본값으로 시작하며 안내 배너를 띄운다.
- 공유 링크는 `location.origin + location.pathname + '#fx=...'` 형태로 만든다.

### 2.5 시각 방향

- **방향**: 1970년대 방송용 오실로스코프와 카세트 덱에서 영감을 받은 **레트로퓨처리즘 사운드 랩**. 딥 네이비-블랙 바탕, 형광 민트/앰버/마젠타 포인트, 계기판 눈금·상태 LED·스캔라인 질감, 모노스페이스 숫자 판독기.
- **차별점**: 첫 화면의 원형 "보이스 다이얼"과 실제 파형을 닮은 오실로스코프 패널. 모든 결과 화면은 파형 비교를 중심에 두고, 소리 없이도 길이·진폭 차이를 읽을 수 있다.
- **밝게 테마**: 같은 계기판 언어를 유지한 "주광 실험실" 팔레트(연한 쿨 민트-그레이 바탕, 짙은 청록 잉크, 고대비 포인트). 단순 색 반전이 아니라 대비를 다시 계산한 별도 토큰.
- **글꼴**: 라틴 문자·숫자·판독기에는 Space Mono(로컬 번들, 서브셋), 한글 본문·제목에는 시스템 산세리프(`Apple SD Gothic Neo`, `Noto Sans KR`, `Malgun Gothic`)를 사용한다. 외부 글꼴 요청은 없다.
- **아이콘**: 이모지 대신 직접 만든 인라인 SVG 선 아이콘을 사용한다. 프리셋 9종은 각각 고유한 선 아이콘과 장식용 신호 막대를 가진다.
- **모션**: 녹음 링 펄스, 레벨 미터, 파형 그리기만 절제해 사용한다. `prefers-reduced-motion` 또는 설정의 "모션 줄이기"에서 즉시 표시로 바꾼다. 홈의 "녹음 시작" 버튼에 금빛 펄스(`btn-pulse`)를 적용한다.

### 2.6 PWA와 CSP

- `index.html`에 프로덕션 CSP 메타 태그를 둔다: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'`.
- 개발 서버에서는 Vite HMR을 위해 플러그인이 개발용 CSP(`style-src 'unsafe-inline'`, `connect-src ws:`)로 바꿔 끼운다. 빌드 결과물에는 위의 엄격한 CSP만 남는다.
- 서비스 워커는 Vite 빌드 플러그인이 `dist/sw.js`로 생성한다. 빌드된 HTML·JS·CSS와 `public/` 정적 파일 목록을 버전 해시와 함께 precache하고, 내비게이션은 네트워크 우선·오프라인 시 캐시된 `index.html`로 응답한다. 정적 자산은 캐시 우선이다.
- `vite.config.ts`의 `base: './'`로 GitHub Pages 하위 경로에서도 동작하게 한다.
- 서비스 워커 등록은 프로덕션 빌드에서만 수행한다.

### 2.7 테스트 도구

- 단위 테스트는 Vitest(Node 환경)로 실행하며, Web Audio 객체 없이도 검증 가능한 순수 함수(파라미터·효과 계획·WAV·피크·정규화·병합·저장소)에 집중한다.
- Playwright E2E 명세(`tests/e2e/voice-lab.spec.ts`)를 저장소에 포함한다. Chromium 가짜 마이크 플래그와 권한 모킹을 사용하는 시나리오를 작성한다.
- 실제 브라우저 확인은 전역 규칙에 따라 ego-browser로 수행한다. 실제 스마트폰 마이크·iOS Safari·스크린리더 확인은 기기 의존 수동 QA 항목으로 남긴다.

---

## 3. 화면·라우팅 설계

| 해시 | 화면 | 설명 |
| --- | --- | --- |
| `#/home` | 홈 | 다이얼 히어로, 녹음/파일 CTA, 최근 클립 이어 하기, 프리셋 9종 카드, 안내 |
| `#/record` | 녹음 | 대기·권한 요청·녹음 중·처리 중·오류 상태. 직접 진입 시 자동으로 권한을 묻지 않음 |
| `#/result` | 변신 결과 | 원본 메타, 프리셋 선택, 파형 비교, A/B·연속 재생, 원리 카드, WAV/PNG 저장, 다음 작업 |
| `#/lab` | 실험실 | 커스텀 슬라이더 6개, 프리셋 불러오기, 초기화, 공유 링크, 적용 |
| `#/quiz` | 소리 원리 퀴즈 | 4문항, 즉시 해설, 다시 풀기 |
| `#/class` | 수업 카드 | A4 1장 인쇄용 40분 수업안 + 관찰 질문 |
| `#/help` | 소리 원리 | 프리셋별 원리, 테이프·진동·메아리·대역 설명, 안전·개인정보 |
| `#/duo` | 대화 장면 | 목소리 A·B 녹음/파일, 각각 효과 선택, 최대 20초 합치기, 듣기·WAV 저장 |
| `#fx=...` | 실험실(공유) | 공유 코드 검증 후 실험실 진입, 유효/무효 배너 |

- 공통 셸: 건너뛰기 링크, 브랜드, 주요 내비게이션, 설정 버튼, `<main>`, 푸터(개인정보·안전 문구·업데이트 내역 버튼).
- 전역 `<dialog>`: 설정, 업데이트 내역, 확인 모달(파괴적 동작용). 네이티브 `<dialog>`의 포커스 트랩·Escape 닫기를 활용한다.
- SPA 내 이동은 `history.pushState` + 즉시 렌더, 뒤로/앞으로 가기는 `popstate`/`hashchange`로 처리한다. 화면을 바꿀 때 이전 화면의 녹음·재생·ResizeObserver를 정리한다.
- 경로 이동 시 `document.title`을 갱신하고 `<main>`으로 포커스를 옮겨 화면 전환을 보조기술에 알린다(최초 로드 제외).

---

## 4. 데이터 모델과 상태

### 4.1 도메인 타입

- `PresetId`: `chipmunk | giant | robot | cave | phone | space | bathroom | chorus | whisper`
- `EffectParams`: 기본 10개 + 확장 6개(§2.1)
- `Preset`: `id, label, description, icon, accent, params, explanation[3], shortChips` — 원리 문구와 카드 문구는 모두 `params` 상수에서 생성해 값과 설명이 어긋나지 않게 한다.
- `PreparedClip`: `{ buffer, warning, trimmed, originalDurationSec, silenceRatio }`
- `DuoState`: `lineA`, `lineB`(원본 버퍼·출처·이름·효과 선택), `result`, `resultInfo`, `processing`

### 4.2 런타임 상태 (`app/store.ts`)

- `clip`: 설계 문서 `ClipState`와 동일. `resultLabel`·`resultIsCustom`·`resultWarning` 등 UI 표시용 필드 추가.
- `settings`: `{ maxRecordSec, volume, reducedMotion, theme }`
- `labDraft`: 실험실에서 편집 중인 `EffectParams` (초기값은 `lastCustom` 또는 기본값)
- `labBanner`: 공유 코드 안내 배너
- `duo`: 대화 장면 상태
- `ui`: `autoStartRecord` 플래그
- 클립 초기화(`resetClip`)는 원본·결과·대화 클립·재생을 모두 비우고 대기 중 녹음도 취소한다.

### 4.3 저장소 (`storage/local.ts`)

- `voice-lab:v1:settings`: 타입·범위를 검증해 병합. 손상된 JSON은 기본값.
- `voice-lab:v1:lastCustom`: 실험실에서 성공적으로 적용하거나 공유 코드를 불러올 때 저장. 손상되면 `null`.
- 두 키 외에는 아무것도 쓰지 않으며, IndexedDB·쿠키·URL에 오디오를 저장하지 않는다. "저장된 설정 초기화"는 두 키만 삭제한다.

---

## 5. 오디오 처리 설계

### 5.1 클립 준비 (`audio/decode.ts`)

1. `AudioContext.decodeAudioData(data.slice(0))`로 디코딩. 실패 시 지정된 한국어 오류 메시지.
2. 채널 평균으로 모노 변환 → 44.1kHz로 선형 보간 리샘플 → `maxSec`에서 자르기.
3. 0.2초 미만이면 `ClipTooShortError`.
4. 원본 기준으로 무음 비율(절댓값 0.01 미만 샘플 비율)이 95% 이상이면 경고 문구를 결과에 담는다.
5. 피크를 -1dBFS로 정규화해 `AudioBuffer`로 반환. 0에 가까운 피크는 0으로 나누지 않는다.
6. UI는 `prepareClip`으로 경고·잘림 여부를 함께 받고, 공개 시그니처 `decodeToMono(ctx, data, maxSec)`도 제공한다.

### 5.2 녹음 (`audio/capture.ts`)

- `getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })`.
- MIME 우선순위: `audio/webm;codecs=opus` → `audio/mp4` → `audio/ogg;codecs=opus` → `audio/webm` → 브라우저 기본.
- `AnalyserNode`의 시간 영역 데이터로 50ms마다 RMS를 계산해 12칸 레벨·dB·문구("매우 작음/작음/보통/큼/매우 큼")를 갱신.
- 타이머는 `Date.now()` 기준. `maxSec` 도달 시 자동 정지. 탭이 숨겨져도 제한 시간은 유지.
- `stop()` 호출 즉시 `recorder.stop()` 후 모든 트랙 `stop()`, Analyser와 임시 `AudioContext`를 닫는다. 청크를 Blob으로 합쳐 반환.
- 권한 거부·장치 없음·점유 중·미지원·기타 오류를 구분해 해결 방법이 담긴 문장으로 변환.
- 세션은 `cancel()`로 폐기 가능. 라우트 이탈·`pagehide`에서 취소하고, 녹음 중일 때만 `beforeunload` 경고를 건다.

### 5.3 효과 렌더 (`audio/effects.ts`, `domain/effect-plan.ts`)

- 순수 함수 `makeEffectPlan(params, sourceDurationSec, sampleRate)`가 정규화된 값, 렌더 길이, 꼬리 길이, 활성 노드 목록, 로봇 base/mod gain, 클램프된 피드백 등을 계산한다.
- `applyParams(buffer, params, sampleRate=44100)`:
  1. 입력 버퍼가 모노 44.1kHz가 아니면 오프라인 컨텍스트로 변환.
  2. `OfflineAudioContext(1, ceil(duration × sampleRate), sampleRate)` 생성.
  3. 메인 소스(`playbackRate=rate`)와 합창 보조 성부 2개(디튠·LFO 변조 딜레이)를 입력 버스에 연결.
  4. 하이패스 → 밴드패스(HP+LP) → 로우패스 → (drive>0일 때) `WaveShaper(tanh)` → 보정 gain 0.7.
  5. 로봇: `GainNode.gain = 1 - mix/2`, 오실레이터 `robotHz` → `mix/2` gain → `GainNode.gain`.
  6. 에코: dry + `DelayNode(echoMs)` wet, `delay → feedbackGain(0~0.7) → delay` 루프.
  7. 리버브: 결정적 난수로 만든 지수 감쇠 임펄스 응답을 `ConvolverNode`에 물리고 dry+wet 합치기.
  8. `DynamicsCompressorNode`(리미터 역할) → destination → `startRendering()`.
  9. 결과를 -1dBFS로 정규화한 뒤 `volume`을 곱한다.
- 설정이 0인 효과는 노드를 만들지 않는다. 예외는 원본 유지 + "이 효과를 적용하지 못했어요. 다시 시도해 주세요." 오류.
- 렌더 중 상태를 표시해 UI가 멈추지 않게 하고, 같은 클립에 대한 연속 클릭은 최신 요청만 반영한다(토큰 비교).

### 5.4 WAV 인코더 (`audio/wav.ts`)

- 44바이트 RIFF/WAVE 헤더 + 16-bit little-endian PCM 모노 44.1kHz.
- float 샘플을 `clamp(-1, 1) × 32767` 후 반올림. `Blob` 타입 `audio/wav`.
- 파일명은 `voice-lab_{presetId|custom|duo}_{YYYYMMDD_HHMM}.wav`. PNG는 `voice-lab_waveform_{presetId|custom}_{YYYYMMDD_HHMM}.png`.

### 5.5 재생 (`audio/player.ts`)

- 하나의 `AudioContext`와 master `GainNode`를 재사용한다. master gain = 설정 볼륨 × 0.8(안전 여유).
- `play(kind, buffer)`는 현재 재생을 즉시 멈추고 15ms 페이드 인·종료 20ms 페이드 아웃으로 시작한다.
- `playSequence(original, result, gapMs=1500)`은 원본 종료 후 1.5초 뒤 결과를 재생한다. 중지 시 예약 타이머도 취소한다.
- 콜백으로 재생 상태·진행률을 UI에 전달한다. `visibilitychange`에서 숨김 시 정지, 라우트 이탈 시 정지.
- 같은 재생 버튼을 다시 누르면 정지한다.

### 5.6 대화 장면 병합 (`audio/concat.ts`)

- 각 줄에 효과를 적용한 버퍼를 0.35초 무음 간격과 함께 이어 붙이고 전체를 20초로 자른다.
- 20초를 넘기면 `trimmed=true`를 반환해 안내한다. 각 줄은 녹음/파일 준비 규칙(최대 5/10초, 정규화)을 따른다.

### 5.7 파형 (`domain/peaks.ts`, `ui/waveform-view.ts`)

- `computePeaks(buffer, buckets=240)`는 버킷별 min/max를 -1~1 범위로 계산한다. 빈 버퍼·1샘플·버킷보다 짧은 버퍼도 안전하게 처리한다.
- `WaveformCanvas`: DPR·ResizeObserver 대응, 격자·눈금·라벨을 캔버스에 그리고 원본(회색 실선 느낌)과 변신(프리셋 색)을 위아래 레인으로 표시. `role="img"`와 길이·변화 설명을 담은 `aria-label`을 갱신. 모션 줄이기에서는 즉시, 아니면 450ms 그리기 전환.
- 파형 카드 PNG는 1200×800 캔버스에 제목·프리셋·원본/변신 파형·길이·원리 3줄·파라미터 요약·개인정보 문구를 그려 저장한다.

---

## 6. 파일 구조 계획

```
voice-lab/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── playwright.config.ts
├── scripts/
│   ├── generate-icons.mjs
│   └── subset-font.mjs (필요 시)
├── public/
│   ├── icons/ (icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png)
│   ├── favicon.svg
│   └── manifest.webmanifest
├── src/
│   ├── main.ts
│   ├── vite-env.d.ts
│   ├── app/
│   │   ├── store.ts
│   │   ├── router.ts
│   │   ├── actions.ts
│   │   ├── dialogs.ts          # 설정·업데이트·확인 모달, 토스트
│   │   └── shell.ts            # 공통 헤더·푸터·건너뛰기 링크
│   ├── audio/
│   │   ├── capture.ts
│   │   ├── decode.ts
│   │   ├── effects.ts
│   │   ├── player.ts
│   │   ├── wav.ts
│   │   ├── concat.ts
│   │   ├── download.ts
│   │   └── recorder.ts         # 뷰에서 쓰는 공통 녹음 컨트롤러(선택)
│   ├── domain/
│   │   ├── types.ts
│   │   ├── params.ts
│   │   ├── presets.ts
│   │   ├── effect-plan.ts
│   │   ├── peaks.ts
│   │   ├── format.ts
│   │   ├── concat.ts
│   │   ├── quiz.ts
│   │   ├── changelog.ts
│   │   └── icons.ts
│   ├── ui/
│   │   ├── icons.ts
│   │   ├── shell.ts
│   │   ├── home.ts
│   │   ├── record-view.ts
│   │   ├── result-view.ts
│   │   ├── lab-view.ts
│   │   ├── waveform-view.ts
│   │   ├── waveform-export.ts
│   │   ├── help.ts
│   │   ├── quiz-view.ts
│   │   ├── class-view.ts
│   │   ├── duo-view.ts
│   │   ├── settings-dialog.ts
│   │   ├── updates-dialog.ts
│   │   └── common.ts
│   ├── storage/
│   │   └── local.ts
│   └── styles/
│       ├── main.css
│       ├── tokens.css
│       ├── base.css
│       ├── components.css
│       ├── views.css
│       └── print.css
├── tests/
│   ├── unit/ (params, presets, effects-config, wav, peaks, storage, concat)
│   └── e2e/voice-lab.spec.ts
└── docs/
    ├── design/voice-lab.md
    ├── plans/voice-lab-implementation-plan.md
    └── UPDATELOG.md
```

---

## 7. 구현 순서

### 단계 1 — 프로젝트 기반과 도메인

- [ ] `package.json`, TypeScript, Vite 설정, 스크립트(`dev`, `build`, `preview`, `test`, `test:e2e`, `typecheck`) 구성
- [ ] 도메인 타입·기본 파라미터·`clampParams`·공유 코드·프리셋 9종 상수와 원리 문구
- [ ] `effect-plan`, `computePeaks`, `normalizePeak`, WAV 인코더, `concat` 순수 함수
- [ ] 저장소 모듈과 설정 기본값
- [ ] 단위 테스트로 도메인 규칙 고정

### 단계 2 — 오디오 엔진

- [ ] `capture.ts`: 권한·MediaRecorder·레벨 미터·타이머·자동 정지·정리·오류 변환
- [ ] `decode.ts`: 디코딩·모노·리샘플·트림·무음 경고·정규화
- [ ] `effects.ts`: OfflineAudioContext 그래프(필터·왜곡·로봇·에코·리버브·합창·컴프레서)
- [ ] `player.ts`: 단일 컨텍스트, A/B·연속 재생, 진행률, 볼륨, 정지
- [ ] `download.ts`: WAV/PNG 다운로드와 URL 해제

### 단계 3 — 셸·홈·녹음·결과

- [ ] 디자인 토큰과 기본 레이아웃, 헤더·푸터·모바일 내비게이션
- [ ] 홈(다이얼 히어로, CTA, 최근 클립, 프리셋 카드)
- [ ] 녹음 화면(대기/요청/녹음/처리/오류, 레벨·타이머, 이탈 정리, `beforeunload`)
- [ ] 결과 화면(프리셋 선택, 파형 비교, A/B·연속 재생, 원리 카드, WAV/PNG, 다시 하기·확인 모달)
- [ ] 파일 불러오기(20MB 제한, 오류·기존 클립 보호)

### 단계 4 — 설정·도움말·실험실·공유

- [ ] 설정 다이얼로그(테마·볼륨·최대 길이·모션·초기화)
- [ ] 소리 원리 도움말 페이지
- [ ] 실험실 화면(슬라이더 6개, 초기화, 프리셋 불러오기, 최근 값, 적용)
- [ ] 공유 코드 생성·복사·해시 진입·오류 배너

### 단계 5 — 확장 기능

- [ ] 퀴즈 4문항과 즉시 해설
- [ ] 수업 카드 A4 1장 인쇄 스타일
- [ ] 효과 4종(우주·욕실·합창·속삭임)과 결과 화면 노출
- [ ] 대화 장면(두 목소리 녹음/파일, 효과 선택, 병합, 듣기, WAV)
- [ ] 파형 카드 PNG 저장
- [ ] 업데이트 내역 모달(`docs/UPDATELOG.md` 번들)

### 단계 6 — PWA·접근성·성능

- [ ] 아이콘 PNG 생성, 매니페스트, 서비스 워커 빌드 플러그인, 오프라인 등록
- [ ] CSP 메타(프로덕션 엄격/개발 완화), 외부 요청 0건 확인
- [ ] 키보드·포커스·`aria-live`·스킵 링크·대비·320px·200% 확대 점검
- [ ] 모션 줄이기(설정 + 시스템 미디어 쿼리) 점검
- [ ] 빌드 gzip 크기와 효과 처리 시간 측정, 필요 시 폰트·코드 축소

### 단계 7 — 테스트와 문서

- [ ] Vitest 단위 테스트 전체 통과
- [ ] Playwright E2E 명세 작성·타입 검사
- [ ] ego-browser로 실제 빌드에서 주요 흐름 검증(홈, 파일 불러오기, 프리셋, A/B, WAV/PNG 다운로드, 실험실·공유, 퀴즈, 수업 카드, 대화 장면, 설정, 테마, 320px, 오프라인)
- [ ] `docs/UPDATELOG.md` 최상단에 오늘 날짜 섹션 추가(계획 문서 작성·기능 구현·검증 결과)
- [ ] `npm test && npm run build` 최종 확인

---

## 8. 접근성·개인정보 체크리스트

- [ ] 모든 버튼은 실제 `<button>`/`<a>`이고 48×48px 이상, 명확한 이름과 가시적 포커스 링을 가진다.
- [ ] 프리셋 카드 버튼은 `aria-pressed`, 슬라이더는 `<label>`+`output`+`aria-valuetext`를 제공한다.
- [ ] 녹음 상태는 1초 단위로 `aria-live="polite"`, 오류는 `role="alert"`로 알린다. 레벨 미터는 텍스트 문구를 함께 표시한다.
- [ ] 파형 캔버스는 `role="img"`와 길이·변화 설명을 가진 `aria-label`을 갖고, 같은 내용을 원리 카드와 길이 비교 문장으로도 제공한다.
- [ ] 자동 재생하지 않는다. 결과 생성 후 사용자가 버튼을 눌러야 소리가 난다.
- [ ] 설정 다이얼로그·확인 모달·업데이트 다이얼로그는 네이티브 `<dialog>`를 사용한다.
- [ ] `prefers-reduced-motion: reduce`와 설정의 모션 줄이기 모두에서 펄스·레벨 애니메이션·파형 전환을 끈다.
- [ ] 다크·라이트 테마의 본문 텍스트 대비 4.5:1 이상, 컨트롤 경계 3:1 이상을 대비 계산 스크립트로 확인한다.
- [ ] 마이크 권한은 `녹음 시작` 클릭 때만 요청한다. 페이지 로드·프리셋 적용·효과 처리·실험실 진입에서는 요청하지 않는다.
- [ ] 녹음/불러온 파일/파형/파일명은 메모리에만 둔다. `localStorage`에는 설정과 마지막 실험실 파라미터만 저장한다.
- [ ] 파일 이름은 경로·제어문자를 제거하고 `textContent`로만 표시한다.
- [ ] `pagehide`·라우트 이탈 시 녹음 스트림을 정지하고, 녹음 중에만 `beforeunload`로 경고한다.
- [ ] 타인의 목소리는 허락을 받아야 한다는 문구를 홈·도움말·녹음 화면·수업 카드에 둔다.

---

## 9. 검증 계획과 완료 기준

### 9.1 자동 테스트

- Vitest: 파라미터 클램프·경계·무시·공유 코드 왕복/버전/범위, 프리셋 9종 값과 원리 3줄, 효과 계획(꼬리 길이·필터 생략·피드백 클램프·로봇 gain), WAV 헤더·길이·클램프, 피크 버킷·빈 버퍼·1샘플, 정규화, 저장소 복원·손상 JSON, 병합·20초 자름.
- Playwright 명세: 홈 무권한·외부 요청 0, 가짜 마이크 녹음·10초 자동 정지·스트림 종료·무자동재생, 다람쥐 적용·파형·원리 카드, WAV 다운로드, 10초 초과 파일 잘림, 권한 거부 대안, 새로 고침 후 클립 소멸·설정 유지·확인 모달, 오프라인 새로 고침, 키보드·320px·모션 줄이기.

### 9.2 ego-browser 검증

- 프로덕션 빌드를 `vite preview`로 띄우고 실제 브라우저에서 확인한다.
- 홈 렌더, 테마 전환, 파일 불러오기(테스트 WAV), 프리셋 9종 적용과 파형·원리 카드, A/B·연속 재생, WAV/PNG 다운로드, 실험실 슬라이더·공유 링크·`#fx=` 재진입, 퀴즈 4문항, 수업 카드 인쇄 레이아웃, 대화 장면 합치기·WAV, 설정 저장·초기화, 새로 고침 후 클립 소멸, 320px 가로 넘침 없음, 오프라인 새로 고침을 확인한다.
- 콘솔 오류·외부 네트워크 요청 0건을 확인한다.

### 9.3 완료 기준

1. `npm run typecheck`, `npm test`, `npm run build`가 오류 없이 통과한다.
2. 빌드 결과의 초기 전송량(gzip)이 80KB 이하이고, 오디오 에셋은 0개다.
3. 위 기능 체크리스트가 모두 구현되어 있다.
4. ego-browser 검증에서 치명적 오류(콘솔 예외, 다운로드 실패, 오프라인 미동작, 가로 넘침)가 없다.
5. `docs/UPDATELOG.md`에 오늘 날짜 섹션으로 변경 내용이 기록되어 있다.
