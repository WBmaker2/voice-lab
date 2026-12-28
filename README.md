# 목소리 변신 연구소 (Voice Lab)

10초 목소리를 녹음해 **다람쥐·거인·로봇·동굴·전화기**를 비롯한 아홉 가지 목소리로 바꿔 듣고, 파형으로 비교한 뒤 WAV로 내려받는 브라우저 속 소리 놀이 연구소입니다.

- 서버·API·AI·계정 없음. 모든 처리는 이 기기 브라우저 안에서만 이루어집니다.
- 마이크 권한은 **녹음 시작**을 누를 때만 요청하고, 녹음이 끝나면 즉시 마이크를 끕니다.
- 오디오는 메모리에만 있고 자동 저장하지 않습니다. `WAV 내려받기`·`PNG 저장`을 누른 파일만 기기에 남아요.
- 설정과 마지막 실험실 값만 `localStorage`에 저장합니다.

## 주요 기능

- **녹음·파일 불러오기**: 최대 10초(설정에서 5초 선택), 실시간 입력 레벨·진행 막대, 자동 정지, 44.1kHz 모노 변환, 무음·짤림 안내, 피크 -1dBFS 정규화
- **변신 프리셋 9종**: 다람쥐, 거인, 로봇, 동굴, 전화기 + 우주(긴 리버브), 욕실(짧은 반사), 합창(디튠 3성), 속삭임(하이패스 + 게인)
- **파형 비교·원리 카드**: 원본과 변신 파형을 위아래로 비교하고, 프리셋 상수에서 바로 만든 원리 3줄과 적용 수치를 표시
- **A/B 듣기**: 원본·결과·연속 듣기(원본 → 1.5초 → 변신), 재생 진행률, 자동 재생 없음
- **저장**: 16-bit PCM 모노 44.1kHz WAV 직접 인코딩, 파형 비교 카드 PNG 저장
- **실험실(커스텀)**: 속도/높이, 로봇 변조, 에코 양·시간, 톤, 음량 슬라이더, 프리셋 값 불러오기, 값 초기화, 마지막 설정 기억
- **공유 링크**: 효과 숫자만 `#fx=...` 코드에 담아 공유. 오디오·파일명은 링크에 포함되지 않음
- **소리 원리 퀴즈**: 4문항, 선택 즉시 정오답·해설, 점수 저장 없음
- **교사용 수업 카드**: 40분 수업 흐름과 관찰 질문을 A4 1장으로 인쇄
- **대화 장면**: 목소리 A·B를 각각 녹음/불러오기하고 효과를 입혀 최대 20초로 이어 붙인 뒤 WAV 저장
- **설정**: 최대 녹음 길이, 재생 볼륨, 모션 줄이기, 테마(밝게/어둡게), 저장된 설정 초기화
- **PWA**: 첫 방문 후 오프라인에서도 UI·파일 불러오기·효과 처리·저장·다운로드 동작 (마이크 권한은 브라우저 정책에 따름)
- **접근성**: 시맨틱 HTML, 키보드 조작, 48px 이상 터치 대상, `aria-live`, 320px 폭 대응, `prefers-reduced-motion`, 다크·라이트 테마 대비 4.5:1 이상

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
npm run typecheck  # TypeScript 검사
npm test           # Vitest 단위 테스트 (64개)
npm run test:e2e   # Playwright E2E (Chromium 설치 필요: npx playwright install chromium)
npm run icons      # public/icons PNG 다시 생성
```

`tests/e2e/voice-lab.spec.ts`에는 Chromium 가짜 마이크 플래그를 사용하는 E2E 명세가 들어 있습니다. 이 저장소를 만든 환경에서는 전역 규칙에 따라 브라우저 확인을 ego-browser로 수행했고, Playwright 브라우저는 내려받아 실행하지 않았습니다. 실제 CI에서 `npm run test:e2e`를 돌리기 전에는 Chromium 설치가 필요합니다.

## 배포

- 배포 주소: **https://wbmaker2.github.io/voice-lab/**
- 저장소: **https://github.com/WBmaker2/voice-lab**

`main` 브랜치에 푸시하면 `.github/workflows/deploy.yml`이 타입 검사·단위 테스트·빌드를 거쳐 `dist/`를 GitHub Pages에 자동 배포합니다. Vite `base: "./"` 설정과 서비스 워커의 상대 경로 덕분에 하위 경로(`/voice-lab/`)에서도 동작합니다. 별도 서버·환경 변수·외부 API는 없습니다.

로컬에서 `npm run build`로 만든 `dist/`를 다른 **HTTPS 정적 호스팅**에 올려도 됩니다.

## 오디오 처리 메모

- 효과 렌더는 `OfflineAudioContext`에서 소스(선택적 합창 보조 성부) → 하이패스/밴드패스/로우패스 → `WaveShaper(tanh)` → 로봇 진폭 변조 → 에코(피드백 최대 0.7) → 리버브(직접 만든 감쇠 임펄스) → 컴프레서 순서로 연결합니다.
- 렌더 결과는 피크 -1dBFS로 맞춘 뒤 음량 값을 곱하므로, 프리셋끼리 음량이 균형을 이루고 실험실 음량 슬라이더가 실제로 크기를 바꿉니다.
- 에코·리버브·합창 꼬리는 결과 길이에 포함해 파형과 길이 표시에 그대로 보여 줍니다.
- 기본 10개 파라미터 외에 확장 효과를 위해 `reverbMix`, `reverbSec`, `chorusMix`, `chorusCents`, `bandpassLowHz`, `bandpassHighHz`를 추가했습니다. 로봇의 밴드패스는 설계 표의 기본 하이패스·로우패스 값을 유지하면서 확장 필드로 표현합니다.
- 공유 코드 `#fx=1....`는 각 값을 고정 소수점 정수로 담아 점(`.`) 구분자를 유지합니다. 버전·필드 수·정수 여부·범위를 모두 통과해야 하며, 잘못된 코드는 기본 설정으로 되돌리고 안내합니다.

## 폴더 구조

```
src/
├── main.ts                 # 부트스트랩·라우팅·서비스 워커 등록
├── app/                    # store, router, actions, shell, dialogs
├── audio/                  # capture, decode, effects, player, wav, concat, download
├── domain/                 # types, params, presets, effect-plan, peaks, concat, quiz, changelog, format
├── ui/                     # home, record, result, lab, waveform, help, quiz, class, duo, dialogs, icons
├── storage/local.ts        # 설정·마지막 실험실 값만 저장
└── styles/                 # tokens, base, components, views, print
tests/unit/                 # Vitest 단위 테스트
tests/e2e/                  # Playwright E2E 명세
docs/
├── design/voice-lab.md                      # 설계 문서
├── plans/voice-lab-implementation-plan.md   # 구현계획
└── UPDATELOG.md                             # 업데이트 내역 (앱 안 ‘업데이트 내역’ 모달에 표시)
```

## 데이터·안전 안내

- 녹음·불러온 파일·파형·파일 이름은 메모리에만 있으며 IndexedDB·쿠키·URL에 저장하지 않습니다.
- `localStorage`에는 `voice-lab:v1:settings`와 `voice-lab:v1:lastCustom` 두 키만 씁니다.
- 타인의 목소리는 꼭 허락을 받고 녹음하고, 사람을 놀리거나 괴롭히는 용도로 사용하지 마세요.
- 큰 소리로 오래 듣지 말고, 학교 공용 기기에서는 사용 후 **새로 녹음**으로 메모리 클립을 지워 주세요.

## 글꼴

라틴 문자·숫자 판독기에는 Space Mono의 서브셋을 로컬 번들로 사용합니다. 라이선스는 `src/assets/fonts/OFL-SpaceMono.txt`를 참고하세요. 한글은 기기의 시스템 산세리프 글꼴을 사용하며 외부 글꼴 요청은 없습니다.
