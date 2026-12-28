# 목소리 변신 연구소 (Voice Lab)

10초 목소리를 녹음해 **다람쥐·거인·로봇·동굴·전화기**를 비롯한 아홉 가지 목소리로 바꿔 듣고, 파형·주파수 지도·기준 음높이(F0)로 비교한 뒤 WAV로 내려받는 브라우저 속 소리 놀이 연구소입니다. 교실에서 바로 쓰는 예측→관찰→설명 활동, 탐구 미션, 모둠 순환 수업 모드, 스토리 보드, 교사용 배포 키트까지 들어 있습니다.

- 서버·API·AI·계정·추적 없음. 모든 처리는 이 기기 브라우저 안에서만 이루어집니다.
- 마이크 권한은 **녹음 시작**을 누를 때만 요청하고, 녹음이 끝나면 즉시 마이크를 끕니다.
- 오디오는 기본적으로 메모리에만 있고 자동 저장하지 않습니다. `WAV 내려받기`·`PNG/자막 저장`을 누른 파일만 기기에 남아요.
- `localStorage`에는 설정, 마지막 실험실 값, 이름 붙인 실험실 설정(숫자)만 저장합니다. **선택형 프로젝트 보관함**을 직접 켠 경우에만 원본 목소리가 이 브라우저(IndexedDB)에 저장되며 언제든 모두 삭제할 수 있습니다.

## 주요 기능

- **녹음·파일 불러오기**: 최대 10초(설정에서 5초 선택), 실시간 입력 레벨·화면 읽기 안내, 자동 정지, 44.1kHz 모노 변환, 무음·짤림 안내, 피크 -1dBFS 정규화.
  - **AudioWorklet PCM 녹음**: 마이크 소리를 오디오 스레드에서 바로 모아 변환 왕복을 줄이고, 지원하지 않는 브라우저는 MediaRecorder로 자동 전환합니다.
  - **긴 파일**: 5분 초과~15분 이하 파일은 16kHz로 가볍게 읽은 뒤 시작 구간을 고르는 창에서 최대 길이만 사용합니다. 15분이 넘으면 안내하고 거부합니다.
- **변신 프리셋 9종 + 내장 레시피 8종**: 다람쥐·거인·로봇·동굴·전화기와 확장 효과 우주·욕실·합창·속삭임, 그리고 고급 효과를 활용한 ‘라디오 DJ·외계인 손님·수중 전화기’ 등 레시피 카드.
- **체감 음량 맞춤**: 무음 구간을 뺀 활성 RMS를 기준으로 효과 결과의 크기를 비슷하게 맞춥니다(피크는 -1dBFS 아래 유지, 설정에서 끌 수 있음). 리버브는 프리딜레이·초기 반사·고역 감쇠를 넣어 자연스럽게 다듬었습니다.
- **파형·주파수 지도·F0**: 원본과 변신 파형을 비교하고, 필요할 때만 불러오는 0~8kHz 주파수 지도에 기준 음높이(F0) 점선과 “평균 높이 210Hz → 357Hz(약 1.70배)” 요약을 표시합니다. STFT·F0 분석은 웹 워커에서 처리하고 실패 시 메인 스레드로 폴백합니다.
- **빠른 프리셋·클립 다듬기·비교 핀**: 결과 상단 가로 스크롤 칩, 앞뒤 자르기·되돌리기, 최대 2개 고정(핀 WAV 저장·현재 결과와의 길이/음량 차이·이름 바꾸기).
- **A/B 듣기·저장**: 원본·결과·연속 듣기, 16-bit PCM 모노 44.1kHz WAV(스테레오 실험 시 2채널), 파형 카드 PNG.
- **실험실**: 속도/높이, 로봇 변조, 에코, 톤, 음량과 접이식 고급 효과(로봇 진동, 하이패스·로우패스, 밴드패스, 드라이브, 리버브, 합창, **몸통 크기(바디) EQ**, **피치 변조(베타, 반음)**). 이름 붙인 ‘내 설정’ 최대 5개, JSON 내보내기/가져오기, 공유 링크(`#fx=2.…`, 이전 `#fx=1.…`도 호환), 휴대폰 공유 시트.
- **예측 모드(POE)**: 프리셋 적용 전에 높이·길이를 예측하고 결과 화면에서 맞음/달랐음을 확인합니다. 예측 결과는 탐구 노트·인쇄·PNG에 기록됩니다.
- **탐구 미션·관찰 노트**: 미션 4종 + **커스텀 미션 빌더**(제목·목표·질문·시작 설정 → `#/missions?m=…` 링크 + QR 코드). 측정값 넣기(길이·음량·피크·F0), 설명 문장 빌더, 자기평가, 원본/변신 미니 파형이 들어간 PNG 카드와 A4 인쇄.
- **수업 도구**: 4문항 소리 원리 퀴즈, **20·40·80분 수업 카드**(한국어/English 인쇄, 오개념 점검·평가 루브릭·교육과정 연계), 프로젝터용 40분 수업 모드(타이머·단계 이동·전체 화면)와 **모둠 순환(8분 × 4)**, 역할/스테이션 카드, 모둠 순환 활동지(A4 1장). 타이머는 화면 이동 뒤에도 이어지고, 작동 중 화면 꺼짐 방지(Wake Lock)와 CSS **발표 모드**를 지원합니다.
- **스토리 보드**: 4개 슬롯에 목소리·효과·자막을 넣고 합성 배경음(빗소리·바람·모닥불)과 함께 최대 30초 장면으로 합쳐 WAV와 SRT 자막으로 저장합니다.
- **쉬운 모드**: 프리셋 4종·큰 버튼·짧은 설명만 보여 주는 모드.
- **영어 모드**: 주요 화면·활동 카드·프리셋 설명·소리 원리 도움말·대화 장면 안내까지 English로 전환합니다.
- **PWA·오프라인**: 첫 방문 후 오프라인에서도 UI·파일 불러오기·효과 처리·저장·다운로드·교사용 키트가 동작합니다. 실험실·원리 퀴즈 바로가기, 새 버전 준비 안내 포함.
- **접근성**: 시맨틱 HTML, 키보드 조작, 48px 이상 터치 대상, `aria-live`, 320px 대응, `prefers-reduced-motion`, axe WCAG 2.1 A/AA 검사 통과.

## 실행 방법

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # dist/ 정적 빌드
npm run preview    # 빌드 결과 미리보기 (http://127.0.0.1:4173)
```

> 마이크 권한은 HTTPS 또는 localhost 계열 주소에서만 열립니다. 파일 불러오기·효과 처리·실험실은 HTTP에서도 동작합니다.

### 검사 명령

```bash
npm run typecheck     # TypeScript 검사
npm test              # Vitest 단위 테스트 (14개 파일, 108개)
npm run check:bundle  # 초기 gzip 80KB 예산 + 오프라인 프리캐시 350KB 예산 + 오디오 0개
npm run test:e2e      # Playwright E2E·axe·시각 회귀 (Chromium·Firefox·WebKit)
npm run changelog:draft # 최근 커밋에서 docs/UPDATELOG.md 초안 출력 (--write로 반영)
npm run icons         # public/icons PNG 다시 생성
```

- `tests/e2e/voice-lab.spec.ts`: 가짜 마이크 녹음(AudioWorklet PCM), 파일 규칙, 설정, 오프라인, 320px, 실험실, 퀴즈·수업 카드·대화 장면
- `tests/e2e/improvements.spec.ts`: 빠른 프리셋·주파수 지도·트림·핀, 고급 효과·내 설정·시각 비교·스테레오, 긴 파일 구간 선택·미션 PNG·수업 모드·영어 전환
- `tests/e2e/round3.spec.ts`: 예측·핀 확장·F0·레시피·바디/피치, 커스텀 미션·QR·문장 빌더·자기평가·측정값, 수업 모드 복원·모둠 순환·발표 모드·수업 카드 변형·쉬운 모드, 스토리 보드 WAV/SRT, 프로젝트 보관함, 15분 초과 거부
- `tests/e2e/accessibility.spec.ts`: axe 검사
- `tests/e2e/visual.spec.ts`: 홈·결과·미션·수업 모드·모바일 320px 시각 회귀(CI Linux 기준 이미지와 비교, 로컬은 비교 생략)

처음 E2E를 실행하려면 `npx playwright install chromium firefox webkit`가 필요합니다. QA 워크플로는 `.github/workflows/qa.yml`에서 3개 브라우저 E2E·axe·시각 회귀와 Lighthouse CI(Performance/Accessibility/Best Practices 예산)를 실행합니다. 시각 기준 이미지는 `workflow_dispatch`의 `update_snapshots` 옵션으로 다시 만들 수 있습니다. 실제 기기·스크린리더 점검 항목은 [`docs/qa/device-matrix.md`](docs/qa/device-matrix.md), 교사용 자료는 [`docs/teacher-kit/`](docs/teacher-kit/README.md)에 있습니다.

## 자동 검사와 배포

- 배포 주소: **https://wbmaker2.github.io/voice-lab/**
- 저장소: **https://github.com/WBmaker2/voice-lab**
- 의견·버그 신고: **https://github.com/WBmaker2/voice-lab/issues** (앱 안에서는 버튼을 누를 때만 외부로 이동합니다)
- 교사용 오프라인 키트: **https://wbmaker2.github.io/voice-lab/teacher-kit.html**

`main` 브랜치에 푸시하면 `.github/workflows/deploy.yml`이 타입 검사·단위 테스트·빌드·번들 예산 검사를 거쳐 `dist/`를 GitHub Pages에 자동 배포합니다. Vite `base: "./"` 설정과 서비스 워커의 상대 경로 덕분에 하위 경로(`/voice-lab/`)에서도 동작합니다. 별도 서버·환경 변수·외부 API는 없습니다.

로컬에서 `npm run build`로 만든 `dist/`를 다른 **HTTPS 정적 호스팅**에 올려도 됩니다.

## 오디오 처리 메모

- 효과 렌더는 `OfflineAudioContext`에서 소스(선택적 합창 보조 성부) → 톤 필터 → 바디/포먼트 EQ → `WaveShaper(tanh)` → 로봇 진폭 변조 → 에코 → 리버브 → 컴프레서 순서로 연결합니다.
- **바디(포먼트) EQ**는 `bodyShift`(-1~1)에 따라 280Hz 로우셸프·900Hz 피킹·2.6kHz 하이셸프를 조절해 “큰 목소리 ↔ 작은 목소리”를 표현합니다.
- **피치 변조(베타)**는 `pitchShift`(-5~+5 반음)만큼 OLA(오버랩-가드 Hann 그레인 시간 늘림 + 비율 재샘플링)로 길이를 유지한 채 음높이를 옮깁니다. 렌더 뒤 JS 후처리로 적용합니다.
- 렌더 결과는 활성 RMS 기준 음량(-15dBFS 목표, 최대 +12dB 증폭)에 맞춘 뒤 피크가 -1dBFS를 넘으면 비례 축소합니다. 자동 음량 맞춤을 끄면 기존처럼 피크만 맞춥니다.
- 리버브 임펄스는 결정적 난수로 만들며 프리딜레이, 초기 반사, 시간에 따른 고역 감쇠를 포함합니다. 스테레오 실험에서는 좌우에 다른 시드의 임펄스를 씁니다.
- 에코·리버브·합창 꼬리는 결과 길이에 포함해 파형과 길이 표시에 그대로 보여 줍니다.
- 기본 16개 파라미터 외에 `bodyShift`, `pitchShift`를 추가했습니다. 공유 코드는 `#fx=2.` + 18개 고정 소수점 정수이며, `#fx=1.`(16개) 링크도 새 필드를 기본값으로 채워 계속 읽습니다.
- **스펙트로그램**은 Hann 창, FFT 1024, 0~8kHz를 60~200개 열로 나눠 계산하고, **F0 추정**은 약 11kHz로 다운샘플한 60ms 프레임의 정규화 자기상관으로 수행합니다. 두 분석은 웹 워커(`workers/analysis-worker.ts`)에서 처리하며 워커를 쓸 수 없으면 메인 스레드에서 계산합니다.
- **PCM 녹음**은 `public/pcm-recorder-worklet.js`가 4,096프레임 단위로 샘플을 모아 전송합니다. `audioWorklet.addModule`이 실패하면 MediaRecorder 경로로 자동 폴백합니다.
- **긴 파일**은 16kHz `OfflineAudioContext`로 디코딩해 메모리를 1/3 수준으로 줄인 뒤 선택한 구간만 44.1kHz 모노로 다시 샘플링합니다. 브라우저 내장 파일 디코더(`decodeAudioData`) 자체는 메인 스레드 API만 제공하므로, 파일 디코딩은 브라우저 내부 스레드에 맡기고 무거운 STFT·F0 분석을 워커로 옮겼습니다.
- **WebCodecs 결정**: MP3·AAC·WebM 컨테이너를 직접 해석하는 디먹서는 외부 의존성 최소화 원칙에서 도입하지 않았습니다. 스토리 보드 배경음은 Web Audio 없이 순수 JS로 합성한 노이즈(빗소리·바람·모닥불)를 섞습니다.
- **QR 코드**는 MIT 라이선스 `qrcode-generator`(번들 포함, 외부 요청 없음)를 미션 화면 지연 로딩 청크에서만 사용합니다.

## 폴더 구조

```
src/
├── main.ts                 # 부트스트랩·라우팅·서비스 워커 등록·새 버전 안내
├── i18n.ts                 # 한국어/English 전환 도우미
├── app/                    # store, router, actions, shell, events, errors
├── audio/                  # capture, decode(긴 파일 구간), effects, player, wav, concat, download
├── domain/                 # types, params, presets, recipes, effect-plan, loudness, pitch, pitch-shift,
│                           # spectrogram, prediction, sentence, missions, custom-mission, classroom,
│                           # class-card, story, quiz, changelog, format
├── ui/                     # home, record, result, lab, spectrogram, missions, mission-export, classroom,
│                           # class, story, duo, help, quiz, updates, dialogs, qr-code, waveform, icons
├── workers/analysis-worker.ts # STFT·F0 분석 워커
├── storage/local.ts        # 설정·마지막 실험실 값·내 설정(숫자)만 저장
├── storage/projects.ts     # 선택형 IndexedDB 프로젝트 보관함
├── styles/                 # tokens, base, components, views, print, improvements, round3
public/
├── pcm-recorder-worklet.js # AudioWorklet PCM 수집기
├── teacher-kit.html        # 오프라인 인쇄용 교사 배포 키트 (A4 5장)
└── manifest.webmanifest    # PWA 매니페스트·바로가기
scripts/
├── check-bundle-budget.mjs # 초기 80KB + 프리캐시 350KB 예산 검사
├── draft-updatelog.mjs     # 업데이트 내역 초안
└── generate-icons.mjs      # 아이콘 PNG 생성
tests/
├── unit/                   # Vitest 단위 테스트 (14개 파일)
└── e2e/                    # Playwright E2E + axe + 시각 회귀 (5개 파일)
docs/
├── design/voice-lab.md                      # 설계 문서
├── plans/voice-lab-implementation-plan.md   # 1차 구현계획
├── plans/voice-lab-improvement-plan.md      # 2차 개선계획
├── plans/voice-lab-roadmap-round3-plan.md   # 3차 개선계획
├── qa/device-matrix.md                      # 기기·접근성 QA 점검표
├── teacher-kit/                             # 교사용 배포 키트 문서
└── UPDATELOG.md                             # 업데이트 내역 (앱 안 ‘업데이트 내역’ 모달에 표시)
```

## 데이터·안전 안내

- 녹음·불러온 파일·파형·파일 이름은 메모리에만 있으며 IndexedDB·쿠키·URL에 저장하지 않습니다.
- `localStorage`에는 `voice-lab:v1:settings`, `voice-lab:v1:lastCustom`, `voice-lab:v1:myPresets` 세 키만 씁니다. 모두 설정과 숫자 파라미터이며 오디오는 들어가지 않습니다.
- 수업 모드 타이머 상태는 같은 탭의 `sessionStorage`에만 저장하고 탭을 닫으면 사라집니다.
- 선택형 프로젝트 보관함을 설정에서 직접 켠 경우에만 원본 목소리 PCM과 효과 설정이 이 브라우저의 IndexedDB(`voice-lab-projects`)에 저장됩니다. 홈 화면에서 프로젝트별 삭제·전체 삭제가 가능하고, 설정을 초기화해도 함께 지워집니다.
- 타인의 목소리는 꼭 허락을 받고 녹음하고, 사람을 놀리거나 괴롭히는 용도로 사용하지 마세요.
- 큰 소리로 오래 듣지 말고, 학교 공용 기기에서는 사용 후 **새로 녹음**으로 메모리 클립을 지워 주세요. 공용 기기에서는 설정의 ‘저장된 설정 초기화’로 내 설정도 지울 수 있습니다.

## 글꼴·라이선스

라틴 문자·숫자 판독기에는 Space Mono의 서브셋을 로컬 번들로 사용합니다. 라이선스는 `src/assets/fonts/OFL-SpaceMono.txt`를 참고하세요. 한글은 기기의 시스템 산세리프 글꼴을 사용하며 외부 글꼴 요청은 없습니다. QR 코드 생성에는 MIT 라이선스 `qrcode-generator`를 사용합니다.
