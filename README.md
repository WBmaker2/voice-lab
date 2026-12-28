# 목소리 변신 연구소 (Voice Lab)

10초 목소리를 녹음해 **다람쥐·거인·로봇·동굴·전화기**를 비롯한 아홉 가지 목소리로 바꿔 듣고, 파형과 주파수 지도로 비교한 뒤 WAV로 내려받는 브라우저 속 소리 놀이 연구소입니다. 교실에서 바로 쓰는 탐구 미션·수업 모드·영어 모드도 들어 있습니다.

- 서버·API·AI·계정 없음. 모든 처리는 이 기기 브라우저 안에서만 이루어집니다.
- 마이크 권한은 **녹음 시작**을 누를 때만 요청하고, 녹음이 끝나면 즉시 마이크를 끕니다.
- 오디오는 메모리에만 있고 자동 저장하지 않습니다. `WAV 내려받기`·`PNG 저장`을 누른 파일만 기기에 남아요.
- `localStorage`에는 설정, 마지막 실험실 값, 이름 붙인 실험실 설정(숫자)만 저장합니다.

## 주요 기능

- **녹음·파일 불러오기**: 최대 10초(설정에서 5초 선택), 실시간 입력 레벨·진행 막대와 화면 읽기 안내, 자동 정지, 44.1kHz 모노 변환, 무음·짤림 안내, 피크 -1dBFS 정규화, 5분 초과 파일 사전 거부
- **AudioWorklet PCM 녹음**: 마이크 소리를 오디오 스레드에서 바로 모아 변환 왕복을 줄입니다. 지원하지 않는 브라우저는 MediaRecorder 방식으로 자동 전환합니다.
- **변신 프리셋 9종**: 다람쥐, 거인, 로봇, 동굴, 전화기 + 우주(긴 리버브), 욕실(짧은 반사), 합창(디튠 3성), 속삭임(하이패스 + 게인)
- **체감 음량 맞춤**: 무음 구간을 뺀 활성 RMS를 기준으로 효과 결과의 크기를 비슷하게 맞춥니다(피크는 -1dBFS 아래 유지, 설정에서 끌 수 있음). 리버브는 프리딜레이·초기 반사·고역 감쇠를 넣어 자연스럽게 다듬었습니다.
- **파형·주파수 지도 비교**: 원본과 변신 파형을 위아래로 비교하고, 필요할 때만 불러오는 0~8kHz 주파수 지도와 소리 없이 읽는 요약 문장을 제공합니다.
- **빠른 프리셋·클립 다듬기·비교 핀**: 결과 상단 가로 스크롤 칩으로 바로 효과를 바꾸고, 앞뒤를 잘라 쓰고 되돌리며, 마음에 드는 결과를 최대 2개까지 고정해 번갈아 듣습니다.
- **A/B 듣기**: 원본·결과·연속 듣기(원본 → 1.5초 → 변신), 재생 진행률, 자동 재생 없음
- **저장**: 16-bit PCM 모노 44.1kHz WAV(스테레오 실험 시 2채널 WAV), 파형 비교 카드 PNG
- **실험실(커스텀)**: 속도/높이, 로봇 변조, 에코 양·시간, 톤, 음량 슬라이더와 접이식 고급 효과(로봇 진동, 하이패스·로우패스, 밴드패스, 드라이브, 리버브, 합창), 프리셋 값 불러오기, 이름 붙인 ‘내 설정’ 최대 5개
- **시각 비교 모드(조용한 실험실)**: 소리를 내지 않고 파형·주파수 지도·수치·원리 카드·WAV 저장만 사용합니다.
- **공유 링크**: 효과 숫자만 `#fx=...` 코드에 담아 공유. 오디오·파일명은 링크에 포함되지 않음
- **탐구 미션 4종**: 미션별 실험실 시작값, 관찰 노트, 노트 PNG 카드 저장, A4 1장 인쇄
- **수업 도구**: 4문항 소리 원리 퀴즈, A4 1장 교사용 수업 카드(수업 흐름·관찰 질문·오개념 점검·평가 루브릭·교육과정 연계), 프로젝터용 40분 수업 모드(타이머·단계 이동·전체 화면)
- **영어 모드**: 설정에서 English를 고르면 주요 화면·활동 카드·프리셋 설명이 영어로 바뀝니다. 일부 긴 도움말은 한국어로 남습니다.
- **대화 장면**: 목소리 A·B를 각각 녹음/불러오기하고 효과를 입혀 최대 20초로 이어 붙인 뒤 WAV 저장
- **설정**: 최대 녹음 길이, 재생 볼륨, 테마(밝게/어둡게), 언어, 자동 음량 맞춤, 시각 비교 모드, 스테레오 실험(베타), 모션 줄이기, 저장된 설정 초기화
- **PWA**: 첫 방문 후 오프라인에서도 UI·파일 불러오기·효과 처리·저장·다운로드 동작, 실험실·원리 퀴즈 바로가기, 새 버전 준비 안내
- **접근성**: 시맨틱 HTML, 키보드 조작, 48px 이상 터치 대상, `aria-live`, 320px 폭 대응, `prefers-reduced-motion`, 다크·라이트 테마 대비, axe WCAG 2.1 A/AA 검사 통과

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
npm run typecheck    # TypeScript 검사
npm test             # Vitest 단위 테스트 (12개 파일, 83개)
npm run check:bundle # 첫 화면 gzip 80KB 예산 + 오디오 파일 0개 검사
npm run test:e2e     # Playwright E2E 16개 + axe 접근성 (Chromium 설치 필요)
npm run icons        # public/icons PNG 다시 생성
```

- `tests/e2e/voice-lab.spec.ts`: 가짜 마이크 녹음(AudioWorklet PCM 경로 포함), 파일 규칙, 설정, 오프라인, 320px, 실험실, 퀴즈·수업 카드·대화 장면
- `tests/e2e/improvements.spec.ts`: 빠른 프리셋·주파수 지도·트림·핀, 고급 효과·내 설정·시각 비교·스테레오, 5분 제한·미션 PNG·수업 모드·영어 전환
- `tests/e2e/accessibility.spec.ts`: 홈·설정·업데이트·활동 화면·결과 화면 axe 검사

`npm run test:e2e`는 Chromium을 새로 내려받아 실행하지 않고 이미 설치된 Chromium을 사용합니다. 처음 실행할 때는 `npx playwright install chromium`이 필요합니다. 실제 기기·스크린리더 점검 항목은 [`docs/qa/device-matrix.md`](docs/qa/device-matrix.md)에 정리했습니다.

## 자동 검사와 배포

- 배포 주소: **https://wbmaker2.github.io/voice-lab/**
- 저장소: **https://github.com/WBmaker2/voice-lab**
- 의견·버그 신고: **https://github.com/WBmaker2/voice-lab/issues** (앱 안에서는 버튼을 누를 때만 외부로 이동합니다)

`main` 브랜치에 푸시하면 `.github/workflows/deploy.yml`이 타입 검사·단위 테스트·빌드·번들 예산 검사를 거쳐 `dist/`를 GitHub Pages에 자동 배포합니다. `.github/workflows/qa.yml`은 Pull request와 수동 실행에서 Playwright E2E·axe 검사를 돌립니다. Vite `base: "./"` 설정과 서비스 워커의 상대 경로 덕분에 하위 경로(`/voice-lab/`)에서도 동작합니다. 별도 서버·환경 변수·외부 API는 없습니다.

로컬에서 `npm run build`로 만든 `dist/`를 다른 **HTTPS 정적 호스팅**에 올려도 됩니다.

## 오디오 처리 메모

- 효과 렌더는 `OfflineAudioContext`에서 소스(선택적 합창 보조 성부) → 하이패스/밴드패스/로우패스 → `WaveShaper(tanh)` → 로봇 진폭 변조 → 에코(피드백 최대 0.7) → 리버브 → 컴프레서 순서로 연결합니다.
- 렌더 결과는 활성 RMS를 기준 음량(-15dBFS 목표, 최대 +12dB 증폭)에 맞춘 뒤 피크가 -1dBFS를 넘으면 비례 축소합니다. 설정에서 자동 음량 맞춤을 끄면 기존처럼 피크만 -1dBFS로 맞춥니다.
- 리버브 임펄스는 결정적 난수로 만들며 프리딜레이, 초기 반사, 시간에 따른 고역 감쇠를 포함합니다. 스테레오 실험에서는 좌우에 다른 시드의 임펄스를 씁니다.
- 에코·리버브·합창 꼬리는 결과 길이에 포함해 파형과 길이 표시에 그대로 보여 줍니다.
- 기본 10개 파라미터 외에 확장 효과를 위해 `reverbMix`, `reverbSec`, `chorusMix`, `chorusCents`, `bandpassLowHz`, `bandpassHighHz`를 사용합니다.
- 공유 코드 `#fx=1....`는 각 값을 고정 소수점 정수로 담아 점(`.`) 구분자를 유지합니다. 버전·필드 수·정수 여부·범위를 모두 통과해야 하며, 잘못된 코드는 기본 설정으로 되돌리고 안내합니다.
- **스펙트로그램**은 Hann 창, FFT 1024, 0~8kHz를 60~200개 열로 나눠 `setTimeout`·`requestAnimationFrame`으로 양보하며 계산합니다. 이 모듈은 ‘주파수 지도’를 처음 누를 때만 내려받습니다.
- **PCM 녹음**은 `public/pcm-recorder-worklet.js`가 4,096프레임 단위로 샘플을 모아 전송합니다. `audioWorklet.addModule`이 실패하면 MediaRecorder 경로로 자동 폴백합니다.
- **WebCodecs 결정**: MP3·AAC·WebM 컨테이너를 직접 해석하는 디먹서는 외부 의존성 0 원칙에서 위험·과대하므로 도입하지 않았습니다. 대신 AudioWorklet PCM 녹음, 5분 길이 사전 점검, WAV 직접 처리로 모바일·긴 파일 문제를 해결합니다.

## 폴더 구조

```
src/
├── main.ts                 # 부트스트랩·라우팅·서비스 워커 등록·새 버전 안내
├── i18n.ts                 # 한국어/English 전환 도우미
├── app/                    # store, router, actions, shell, events, errors
├── audio/                  # capture(AudioWorklet PCM), decode, effects, player, wav, concat, download
├── domain/                 # types, params, presets, effect-plan, peaks, loudness, spectrogram, missions, classroom, quiz, changelog, format
├── ui/                     # home, record, result, lab, spectrogram, missions, mission-export, classroom, waveform, help, quiz, class, duo, updates, dialogs, icons
├── storage/local.ts        # 설정·마지막 실험실 값·내 설정(숫자)만 저장
└── styles/                 # tokens, base, components, views, improvements, print
public/
├── pcm-recorder-worklet.js # AudioWorklet PCM 수집기
└── manifest.webmanifest    # PWA 매니페스트·바로가기
scripts/
├── check-bundle-budget.mjs # 초기 로드 gzip 예산 검사
└── generate-icons.mjs      # 아이콘 PNG 생성
tests/
├── unit/                   # Vitest 단위 테스트 (12개 파일)
└── e2e/                    # Playwright E2E + axe 명세 (3개 파일)
docs/
├── design/voice-lab.md                      # 설계 문서
├── plans/voice-lab-implementation-plan.md   # 1차 구현계획
├── plans/voice-lab-improvement-plan.md      # 2차 개선계획
├── qa/device-matrix.md                      # 기기·접근성 QA 점검표
└── UPDATELOG.md                             # 업데이트 내역 (앱 안 ‘업데이트 내역’ 모달에 표시)
```

## 데이터·안전 안내

- 녹음·불러온 파일·파형·파일 이름은 메모리에만 있으며 IndexedDB·쿠키·URL에 저장하지 않습니다.
- `localStorage`에는 `voice-lab:v1:settings`, `voice-lab:v1:lastCustom`, `voice-lab:v1:myPresets` 세 키만 씁니다. 모두 설정과 숫자 파라미터이며 오디오는 들어가지 않습니다.
- 타인의 목소리는 꼭 허락을 받고 녹음하고, 사람을 놀리거나 괴롭히는 용도로 사용하지 마세요.
- 큰 소리로 오래 듣지 말고, 학교 공용 기기에서는 사용 후 **새로 녹음**으로 메모리 클립을 지워 주세요. 공용 기기에서는 설정의 ‘저장된 설정 초기화’로 내 설정도 지울 수 있습니다.

## 글꼴

라틴 문자·숫자 판독기에는 Space Mono의 서브셋을 로컬 번들로 사용합니다. 라이선스는 `src/assets/fonts/OFL-SpaceMono.txt`를 참고하세요. 한글은 기기의 시스템 산세리프 글꼴을 사용하며 외부 글꼴 요청은 없습니다.
