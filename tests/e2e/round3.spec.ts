import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

const BASE_URL = "http://127.0.0.1:4173";

function makeWavBuffer(seconds: number, options: { sampleRate?: number; freq?: number; amplitude?: number } = {}): Buffer {
  const sampleRate = options.sampleRate ?? 44100;
  const frames = Math.floor(seconds * sampleRate);
  const buffer = Buffer.alloc(44 + frames * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + frames * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(frames * 2, 40);
  const freq = options.freq ?? 220;
  const amplitude = options.amplitude ?? 0.55;
  for (let i = 0; i < frames; i += 1) {
    const t = i / sampleRate;
    const env = Math.min(1, t * 12, (seconds - t) * 12);
    const sample = (Math.sin(2 * Math.PI * freq * t) * 0.7 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.2) * env * amplitude;
    buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), 44 + i * 2);
  }
  return buffer;
}

function writeWav(name: string, seconds: number, options?: Parameters<typeof makeWavBuffer>[1]): string {
  const path = test.info().outputPath(name);
  fs.writeFileSync(path, makeWavBuffer(seconds, options));
  return path;
}

async function setRange(page: Page, selector: string, value: string): Promise<void> {
  await page.locator(selector).evaluate((element, next) => {
    const input = element as HTMLInputElement;
    input.value = next;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

async function spa(page: Page, hash: string): Promise<void> {
  await page.evaluate((next) => {
    window.location.hash = next;
  }, hash);
}

async function uploadMain(page: Page, path: string): Promise<void> {
  await page.goto(BASE_URL + "/#/home");
  await page.setInputFiles("#global-file-input", [path]);
  await expect(page).toHaveURL(/#\/result$/);
  await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
}

async function applyPreset(page: Page, id: string, label: string): Promise<void> {
  await page.locator(`.preset-pick[data-preset="${id}"]`).click();
  await expect(page.locator("#result-title")).toContainText(label);
  await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");
}

/* ------------------------------------------------------------------ */
/* 1. POE prediction, pin extras, spectrum F0, lab body/pitch/recipes  */
/* ------------------------------------------------------------------ */

test("prediction dialog, pin rename/WAV/delta, F0 spectrum and lab recipes + body/pitch", async ({ page }) => {
  test.setTimeout(90_000);
  const wavPath = writeWav("round3-main.wav", 2.4);

  await page.goto(BASE_URL + "/#/home");
  await page.locator("#open-settings").click();
  await page.locator("#settings-prediction-mode").check();
  await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();
  await expect(page.locator("#settings-dialog")).not.toBeVisible();

  await page.setInputFiles("#global-file-input", [wavPath]);
  await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");

  // Prediction dialog appears before transformation and blocks submit until both guesses exist.
  await page.locator('.preset-pick[data-preset="chipmunk"]').click();
  await expect(page.locator("#prediction-dialog")).toBeVisible();
  await expect(page.locator("#prediction-submit")).toBeDisabled();
  await page.locator('[data-pred-pitch="higher"]').click();
  await expect(page.locator("#prediction-submit")).toBeDisabled();
  await page.locator('[data-pred-length="shorter"]').click();
  await expect(page.locator("#prediction-submit")).toBeEnabled();
  await page.locator("#prediction-submit").click();
  await expect(page.locator("#prediction-dialog")).not.toBeVisible();
  await expect(page.locator("#result-title")).toContainText("다람쥐");
  await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#prediction-result")).toBeVisible();
  await expect(page.locator("#prediction-result")).toContainText("나의 예측과 실제");
  await expect(page.locator("#prediction-result")).toContainText("두 가지 모두 맞혔어요!");
  await expect(page.locator("#prediction-result")).toContainText("높아짐");
  await expect(page.locator("#prediction-result")).toContainText("짧아짐");

  // Spectrum summary includes the estimated F0 change (worker with main-thread fallback).
  await page.locator("#viz-spectrum").click();
  await expect(page.locator("#spectrum-summary")).toContainText("평균 높이", { timeout: 20_000 });
  await expect(page.locator("#spectrum-summary")).toContainText(/배 높아졌어요/);
  await page.locator("#viz-wave").click();

  // Pin: delta row, rename, WAV download.
  await page.locator("#pin-add").click();
  await expect(page.locator(".pin-card")).toHaveCount(1);
  await expect(page.locator(".pin-card__delta")).toContainText("현재 대비");
  await page.locator("[data-pin-rename]").click();
  const renameInput = page.locator("[data-pin-rename-input]");
  await expect(renameInput).toBeVisible();
  await renameInput.fill("내 첫 핀");
  await page.locator("[data-pin-rename-save]").click();
  await expect(page.locator(".pin-card strong")).toHaveText("내 첫 핀");
  const pinDownloadPromise = page.waitForEvent("download");
  await page.locator("[data-pin-wav]").click();
  const pinDownload = await pinDownloadPromise;
  expect(pinDownload.suggestedFilename()).toMatch(/^voice-lab_pin-chipmunk_\d{8}_\d{4}\.wav$/);
  const pinPath = test.info().outputPath("pin.wav");
  await pinDownload.saveAs(pinPath);
  const pinWav = fs.readFileSync(pinPath);
  expect(pinWav.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(pinWav.length).toBeGreaterThan(44);

  // Lab: recipe library opens advanced effects, copy/export/import my recipes.
  await page.locator('.result-head__actions a[href="#/lab"]').click();
  await expect(page.locator("#lab-rate")).toBeVisible();
  await page.locator('[data-recipe-open="alien-visitor"]').click();
  await expect(page.locator("#out-rate")).toHaveText("0.86×");
  await expect(page.locator("#lab-advanced")).toHaveAttribute("open", "");
  await expect(page.locator("#out-adv-pitch")).toHaveText("+2.0");
  await expect(page.locator("#out-adv-body")).toHaveText("크게 18%");
  await page.locator('[data-recipe-copy="alien-visitor"]').click();
  await expect(page.locator(".my-preset-row")).toHaveCount(1);
  await expect(page.locator(".my-preset-row")).toContainText("외계인 손님");

  await setRange(page, "#adv-body", "-50");
  await setRange(page, "#adv-pitch", "30");
  await expect(page.locator("#out-adv-body")).toHaveText("크게 50%");
  await expect(page.locator("#out-adv-pitch")).toHaveText("+3.0");
  const shareUrl = await page.locator("#lab-share-url").inputValue();
  expect(shareUrl).toContain("#fx=2.");
  expect(shareUrl).not.toContain("audio");

  const exportPromise = page.waitForEvent("download");
  await page.locator("#lab-my-export").click();
  const exportDownload = await exportPromise;
  expect(exportDownload.suggestedFilename()).toMatch(/^voice-lab_recipes_\d{8}_\d{4}\.json$/);
  const exportPath = test.info().outputPath("recipes.json");
  await exportDownload.saveAs(exportPath);
  const exported = JSON.parse(fs.readFileSync(exportPath, "utf8"));
  expect(exported.app).toBe("voice-lab");
  expect(exported.presets[0].name).toBe("외계인 손님");
  expect(exported.presets[0].params.pitchShift).toBe(2);
  expect(JSON.stringify(exported)).not.toContain("audio");

  await page.locator(".my-preset-row .btn--ghost").click();
  await expect(page.locator(".my-preset-row")).toHaveCount(0);
  await page.setInputFiles("#lab-my-import", [exportPath]);
  await expect(page.locator(".my-preset-row")).toHaveCount(1);
  await expect(page.locator(".my-preset-row")).toContainText("외계인 손님");

  await page.locator("#lab-apply").click();
  await expect(page).toHaveURL(/#\/result$/);
  await expect(page.locator("#result-title")).toContainText("실험실 설정");
  await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#prediction-result")).toBeHidden();
  await expect(page.locator("#loudness-note")).toContainText("활성 음량");
});

/* ------------------------------------------------------------------ */
/* 2. Missions: builder, QR, sentence builder, self assessment, notes  */
/* ------------------------------------------------------------------ */

test("custom mission builder, QR, sentence builder, self-assessment, measurements and note export", async ({ page }) => {
  test.setTimeout(90_000);
  const wavPath = writeWav("round3-mission.wav", 2.0);
  await uploadMain(page, wavPath);
  await applyPreset(page, "chipmunk", "다람쥐");
  await spa(page, "#/missions");
  await expect(page.locator(".mission-card")).toHaveCount(4);

  // Builder creates a link + QR, opens a custom mission and keeps it across SPA navigation.
  await page.locator("#mission-builder > summary").click();
  await page.locator("#builder-title").fill("우리 반 로봇 탐험");
  await page.locator("#builder-goal").fill("로봇 주파수를 바꾸며 떨림이 어떻게 달라지는지 관찰해요.");
  await page.locator("#builder-question").fill("로봇 주파수를 바꾸면 떨림은 어떻게 변할까요?");
  await page.locator("#builder-preset").selectOption("robot");
  await page.locator("#builder-generate").click();
  await expect(page.locator("#builder-result")).toBeVisible();
  const missionUrl = await page.locator("#builder-url").inputValue();
  expect(missionUrl).toContain("#/missions?m=m1.");
  const qrWidth = await page.locator("#builder-qr").evaluate((canvas) => (canvas as HTMLCanvasElement).width);
  expect(qrWidth).toBeGreaterThan(100);

  await page.locator("#builder-apply").click();
  await expect(page).toHaveURL(/#\/missions\?m=m1\./);
  await expect(page.locator(".mission-card")).toHaveCount(5);
  await expect(page.locator(".mission-card--custom")).toContainText("우리 반 로봇 탐험");
  await expect(page.locator("#mission-note-select")).toHaveValue("custom");

  // Starting recipe from the custom mission loads in the Lab and the custom mission survives returning.
  await page.locator('[data-mission-lab="custom"]').click();
  await expect(page).toHaveURL(/#\/lab$/);
  await expect(page.locator("#lab-banner")).toContainText("우리 반 로봇 탐험");
  await expect(page.locator("#lab-robot")).toHaveValue("60");
  await spa(page, "#/missions");
  await expect(page.locator(".mission-card--custom")).toBeVisible();
  await expect(page.locator("#mission-note-select")).toHaveValue("custom");

  // Sentence builder.
  await page.locator("#sentence-builder > summary").click();
  await page.locator("#sentence-what").selectOption("rate");
  await page.locator("#sentence-how").selectOption("faster");
  await page.locator("#sentence-result").selectOption("higherShorter");
  await expect(page.locator("#sentence-preview")).toHaveText("나는 속도와 높이을(를) 빠르게 바꿨더니, 높고 짧아졌다.");
  await page.locator("#sentence-insert").click();
  await expect(page.locator("#note-learned")).toHaveValue(/속도와 높이/);

  // Self assessment.
  await page.locator("#self-assessment > summary").click();
  await page.locator('[data-self-check="0"]').check();
  await page.locator('[data-self-check="1"]').check();
  await page.locator("#self-level").selectOption("strong");
  await expect(page.locator("#self-summary")).toContainText("스스로 평가: 잘함 (점검 2/3)");

  // Measurement insertion (clip + transformed result are still in memory).
  await page.locator("#note-insert-measurement").click();
  const numbers = await page.locator("#note-numbers").inputValue();
  expect(numbers).toContain("원본");
  expect(numbers).toContain("다람쥐");
  expect(numbers).toContain("활성 음량");
  expect(numbers).toContain("평균 높이");

  // Note PNG includes waveforms + extras; print sheet includes SVG waves and QR.
  const pngPromise = page.waitForEvent("download");
  await page.locator("#note-png").click();
  const pngDownload = await pngPromise;
  const pngPath = test.info().outputPath("round3-note.png");
  await pngDownload.saveAs(pngPath);
  const png = fs.readFileSync(pngPath);
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(png.length).toBeGreaterThan(12_000);
  await expect(page.locator("#mission-print .print-wave")).toHaveCount(2);
  await expect(page.locator("#mission-print")).toContainText("스스로 평가: 잘함");
  await expect(page.locator("#mission-print")).toContainText("속도와 높이");
  await expect(page.locator("#mission-print .mission-print__qr img")).toHaveCount(1);

  // Close the custom mission.
  await page.locator("[data-mission-close-custom]").click();
  await expect(page.locator(".mission-card--custom")).toHaveCount(0);
  await expect(page.locator(".mission-card")).toHaveCount(4);

  // Help links to the offline teacher kit.
  await spa(page, "#/help");
  await expect(page.locator("#help-speed")).toBeVisible();
  const kitLink = page.locator('a[href="./teacher-kit.html"]');
  await expect(kitLink).toBeVisible();
  const kit = await page.request.get(BASE_URL + "/teacher-kit.html");
  expect(kit.status()).toBe(200);
  expect(await kit.text()).toContain("교사용 배포 키트");
});

/* ------------------------------------------------------------------ */
/* 3. Classroom persistence/present/rotation + class variants + easy   */
/* ------------------------------------------------------------------ */

test("classroom timer persists, rotation & present modes, class card variants and easy mode", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(BASE_URL + "/#/classroom");
  await expect(page.locator("#classroom-clock")).toHaveText("00:00");
  await page.locator('[data-classroom-mode="rotation"]').click();
  await expect(page.locator(".classroom-step-btn").nth(1)).toContainText("스테이션 1");
  await expect(page.locator(".classroom-step-btn").first()).toContainText("모둠 순환 시작");
  await expect(page.locator("#classroom-roles")).toBeVisible();
  await expect(page.locator(".classroom-role")).toHaveCount(4);
  await page.locator("#classroom-toggle").click();
  await expect(page.locator("#classroom-clock")).not.toHaveText("00:00", { timeout: 3000 });

  // Present mode hides chrome without needing the Fullscreen API.
  await page.locator("#classroom-present").click();
  await expect(page.locator("body")).toHaveAttribute("data-classroom-present", "true");
  await expect(page.locator("#site-header")).toBeHidden();
  await expect(page.locator("#classroom-present")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#classroom-present").click();
  await expect(page.locator("body")).not.toHaveAttribute("data-classroom-present", "true");

  // Navigating away and back keeps the running timer and rotation mode (sessionStorage).
  await spa(page, "#/home");
  await expect(page.locator("#home-record-btn")).toBeVisible();
  await page.waitForTimeout(700);
  await spa(page, "#/classroom");
  await expect(page.locator("#classroom-clock")).not.toHaveText("00:00");
  await expect(page.locator("#classroom-status")).toHaveText("진행 중");
  await expect(page.locator('[data-classroom-mode="rotation"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".classroom-step-btn").nth(1)).toContainText("스테이션 1");
  await page.locator("#classroom-reset").click();
  await expect(page.locator("#classroom-clock")).toHaveText("00:00");
  await expect(page.locator("#classroom-status")).toHaveText("시작 전");

  // Class card variants: 20/40/80 minutes and independent print language.
  await spa(page, "#/class");
  await expect(page.locator("#print-sheet")).toBeVisible();
  await expect(page.locator(".flow-list li")).toHaveCount(6);
  await page.locator('[data-class-duration="20"]').click();
  await expect(page.locator("#print-sheet")).toHaveAttribute("data-duration", "20");
  await expect(page.locator(".flow-list li")).toHaveCount(5);
  await page.locator('[data-class-duration="80"]').click();
  await expect(page.locator(".flow-list li")).toHaveCount(8);
  await expect(page.locator(".flow-list")).toContainText("0–5분");
  await page.locator('[data-sheet-lang="en"]').click();
  await expect(page.locator("#print-sheet")).toHaveAttribute("data-sheet-lang", "en");
  await expect(page.locator(".flow-list")).toContainText("0–5 min");
  await expect(page.locator("#print-sheet .sheet-title h1")).toContainText("My voice changed");
  await expect(page.locator("#rotation-sheet .rotation-station-card")).toHaveCount(4);
  await expect(page.locator("#rotation-sheet .rotation-role-card")).toHaveCount(4);

  // Easy mode: four presets, bigger buttons, less copy, and English help is complete.
  await spa(page, "#/home");
  await expect(page.locator("#home-record-btn")).toBeVisible();
  await page.locator("#open-settings").click();
  await page.locator("#settings-easy-mode").check();
  await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();
  await expect(page.locator("html")).toHaveAttribute("data-easy", "true");
  await expect(page.locator(".preset-grid--core .preset-card")).toHaveCount(4);
  await expect(page.locator(".preset-section--extra")).toBeHidden();
  await expect(page.locator(".steps-section")).toBeHidden();
  await expect(page.locator(".hero-lead")).toBeHidden();
  const bigButton = await page.locator("#home-record-btn").evaluate((el) => el.getBoundingClientRect().height);
  expect(bigButton).toBeGreaterThanOrEqual(56);

  await page.setInputFiles("#global-file-input", [writeWav("round3-easy.wav", 1.4)]);
  await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
  await expect(page.locator(".preset-pick")).toHaveCount(4);
  await page.locator('.preset-pick[data-preset="chipmunk"]').click();
  await expect(page.locator("#result-title")).toContainText("다람쥐");
  await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator(".quick-preset")).toHaveCount(4);

  await page.locator("#open-settings").click();
  await page.locator("label.segment:has(#settings-lang-en)").click();
  await expect(page.locator("#settings-dialog[open]")).toBeVisible();
  await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();
  await spa(page, "#/help");
  await expect(page.locator("#help-speed")).toContainText("Play faster and pitch rises");
  await expect(page.locator("#help-robot")).toContainText("A robot voice trembles its amplitude regularly");
  await expect(page.locator("#help-safety")).toContainText("care for ears and feelings");
  await expect(page.locator(".help-lang-note")).toHaveCount(0);
});

/* ------------------------------------------------------------------ */
/* 4. Story board: slots, subtitles, ambience, WAV + SRT export        */
/* ------------------------------------------------------------------ */

test("story board mixes four slots with ambience and exports WAV and SRT", async ({ page }) => {
  test.setTimeout(90_000);
  const first = writeWav("story-a.wav", 1.2, { freq: 180 });
  const second = writeWav("story-b.wav", 0.9, { freq: 260 });
  await page.goto(BASE_URL + "/#/story");
  await expect(page.locator("#story-merge-btn")).toBeDisabled();

  await page.setInputFiles("#story-file-0", [first]);
  await expect(page.locator("#story-effect-0")).toBeVisible();
  await page.setInputFiles("#story-file-1", [second]);
  await expect(page.locator("#story-effect-1")).toBeVisible();
  await page.locator("#story-effect-0").selectOption("robot");
  await page.locator("#story-effect-1").selectOption("giant");
  await page.locator("#story-subtitle-0").fill("안녕, 나는 로봇이야.");
  await page.locator("#story-subtitle-1").fill("반가워! 나는 거인이야.");
  await page.locator("#story-title").fill("로봇과 거인");
  await page.locator("#story-ambience").selectOption("rain");
  await page.locator("#story-merge-btn").click();
  await expect(page.locator("#story-result-content")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#story-result-meta")).toContainText("로봇과 거인");
  await expect(page.locator("#story-result-meta")).toContainText("빗소리");
  await expect(page.locator("#story-script li")).toHaveCount(2);
  await expect(page.locator("#story-script")).toContainText("안녕, 나는 로봇이야.");

  // Playback state (auto-play is never used; explicit click starts it).
  await page.locator("#story-play").click();
  await expect(page.locator("#story-play-status")).toContainText("재생 중: 스토리 장면");
  await page.locator("#story-play").click();
  await expect(page.locator("#story-play-status")).toHaveText("아직 재생하지 않았어요");

  const wavPromise = page.waitForEvent("download");
  await page.locator("#story-download-wav").click();
  const wavDownload = await wavPromise;
  expect(wavDownload.suggestedFilename()).toMatch(/^voice-lab_story_\d{8}_\d{4}\.wav$/);
  const wavPath = test.info().outputPath("story.wav");
  await wavDownload.saveAs(wavPath);
  const wav = fs.readFileSync(wavPath);
  expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(wav.length).toBeGreaterThan(44 + 44100);

  const srtPromise = page.waitForEvent("download");
  await page.locator("#story-download-srt").click();
  const srtDownload = await srtPromise;
  expect(srtDownload.suggestedFilename()).toMatch(/^voice-lab_story_\d{8}_\d{4}\.srt$/);
  const srtPath = test.info().outputPath("story.srt");
  await srtDownload.saveAs(srtPath);
  const srt = fs.readFileSync(srtPath, "utf8");
  expect(srt).toContain("00:00:00,000 -->");
  expect(srt).toContain("안녕, 나는 로봇이야.");
  expect(srt).toContain("반가워! 나는 거인이야.");

  // Visual-only mode hides the story play controls.
  await page.locator("#open-settings").click();
  await page.locator("#settings-visual-only").check();
  await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();
  await expect(page.locator("#story-play")).toBeHidden();
  await expect(page.locator("#story-download-wav")).toBeEnabled();
});

/* ------------------------------------------------------------------ */
/* 5. Opt-in project locker (IndexedDB) + >15 minute rejection         */
/* ------------------------------------------------------------------ */

test("opt-in project locker saves, restores and deletes a project across reloads", async ({ page }) => {
  test.setTimeout(90_000);
  const wavPath = writeWav("round3-project.wav", 1.8);
  await page.goto(BASE_URL + "/#/home");
  await page.locator("#open-settings").click();
  await page.locator("#settings-save-projects").check();
  await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();
  await expect(page.locator("#project-panel")).toBeVisible();
  await expect(page.locator("#project-save")).toBeDisabled();

  await page.setInputFiles("#global-file-input", [wavPath]);
  await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
  await applyPreset(page, "chipmunk", "다람쥐");
  await spa(page, "#/home");
  await expect(page.locator("#project-panel")).toBeVisible();
  await page.locator("#project-name").fill("3모둠 로봇");
  await page.locator("#project-save").click();
  await expect(page.locator(".project-row")).toHaveCount(1);
  await expect(page.locator(".project-row")).toContainText("3모둠 로봇");
  await expect(page.locator(".project-row")).toContainText("다람쥐");

  // Full reload clears the memory clip; the project survives and restores the result.
  await page.reload();
  await expect(page.locator("#project-panel")).toBeVisible();
  await expect(page.locator(".project-row")).toHaveCount(1);
  await expect(page.locator("[data-resume]")).toHaveCount(0);
  await page.locator("[data-project-load]").click();
  await expect(page).toHaveURL(/#\/result$/);
  await expect(page.locator("#result-title")).toContainText("다람쥐 목소리로 변신했어요", { timeout: 15_000 });
  await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#meta-original-duration")).toContainText("원본 1.8초");

  await spa(page, "#/home");
  await expect(page.locator(".project-row")).toHaveCount(1);
  await page.locator("[data-project-delete]").click();
  await expect(page.locator(".project-row")).toHaveCount(0);
});

test("files longer than 15 minutes are rejected with guidance", async ({ page }) => {
  test.setTimeout(60_000);
  const hugePath = writeWav("sixteen-minutes.wav", 960, { sampleRate: 8000 });
  expect(fs.statSync(hugePath).size).toBeLessThan(20 * 1024 * 1024);
  await page.goto(BASE_URL + "/#/home");
  await page.setInputFiles("#global-file-input", [hugePath]);
  await expect(page.locator(".toast--error")).toContainText("15분이 넘는 파일", { timeout: 15_000 });
  await expect(page.locator("#home-record-btn")).toBeVisible();
});
