import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

const BASE_URL = "http://127.0.0.1:4173";

function makeWavBuffer(
  seconds: number,
  options: { sampleRate?: number; freq?: number; amplitude?: number } = {},
): Buffer {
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
  const freq = options.freq ?? 240;
  const amplitude = options.amplitude ?? 0.55;
  for (let i = 0; i < frames; i += 1) {
    const t = i / sampleRate;
    const sample = (Math.sin(2 * Math.PI * freq * t) * 0.7 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.2) * amplitude;
    buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), 44 + i * 2);
  }
  return buffer;
}

function writeWav(name: string, seconds: number, options?: Parameters<typeof makeWavBuffer>[1]): string {
  const path = test.info().outputPath(name);
  fs.writeFileSync(path, makeWavBuffer(seconds, options));
  return path;
}

async function uploadAudio(page: Page, filePath: string): Promise<void> {
  await page.setInputFiles("#global-file-input", [filePath]);
  await expect(page).toHaveURL(/#\/result$/);
  await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
}

async function setRange(page: Page, selector: string, value: string): Promise<void> {
  await page.locator(selector).evaluate((element, next) => {
    const input = element as HTMLInputElement;
    input.value = next;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

async function applyPreset(page: Page, presetId: string, label: string): Promise<void> {
  await page.locator(`.preset-pick[data-preset="${presetId}"]`).click();
  await expect(page.locator("#result-title")).toContainText(label);
  await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");
}

/* ------------------------------------------------------------------ */
/* 1. Result workbench: quick presets, spectrum, trim, pins            */
/* ------------------------------------------------------------------ */

test("result workbench: quick presets, lazy spectrum, trim/undo and compare pins", async ({ page }) => {
  test.setTimeout(60_000);
  const wavPath = writeWav("workbench.wav", 2.4);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));

  await page.goto(BASE_URL + "/#/home");
  await uploadAudio(page, wavPath);
  await expect(page.locator("#quick-presets")).toBeHidden();
  await expect(page.locator("#loudness-note")).toHaveCount(0);

  // Applying from the card grid reveals the quick strip and loudness note.
  await applyPreset(page, "chipmunk", "다람쥐");
  await expect(page.locator("#quick-presets")).toBeVisible();
  await expect(page.locator(".quick-preset")).toHaveCount(9);
  await expect(page.locator(".quick-preset[data-quick-preset='chipmunk']")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#loudness-note")).toContainText("자동 음량 맞춤 켜짐");
  await expect(page.locator("#loudness-note")).toContainText("활성 음량");
  await expect(page.locator("#loudness-note")).toContainText("피크");

  // Switch effect from the quick strip without scrolling back to the grid.
  await page.locator(".quick-preset[data-quick-preset='robot']").click();
  await expect(page.locator("#result-title")).toContainText("로봇");
  await expect(page.locator(".preset-pick[data-preset='robot']")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".quick-preset[data-quick-preset='chipmunk']")).toHaveAttribute("aria-pressed", "false");

  // Frequency map loads lazily on first toggle and renders a readable summary.
  expect(requests.some((url) => url.includes("spectrogram-view"))).toBe(false);
  await page.locator("#viz-spectrum").click();
  await expect(page.locator("#spectrum-wrap")).toBeVisible();
  await expect(page.locator("#spectrum-canvas")).toHaveAttribute("aria-label", /0~8kHz 주파수 지도/, { timeout: 15_000 });
  await expect(page.locator("#spectrum-summary")).toBeVisible();
  await expect(page.locator("#spectrum-summary")).not.toBeEmpty();
  await expect(page.locator("#spectrogram-status")).toBeHidden();
  expect(requests.some((url) => url.includes("spectrogram-view"))).toBe(true);
  await page.locator("#viz-wave").click();
  await expect(page.locator("#wave-canvas")).toBeVisible();
  await expect(page.locator("#spectrum-wrap")).toBeHidden();

  // Compare pins keep up to two results and survive effect switches.
  await page.locator("#pin-add").click();
  await expect(page.locator(".pin-card")).toHaveCount(1);
  await expect(page.locator("#pins-count")).toHaveText("1/2");
  await page.locator(".quick-preset[data-quick-preset='phone']").click();
  await expect(page.locator("#result-title")).toContainText("전화기");
  await page.locator("#pin-add").click();
  await expect(page.locator(".pin-card")).toHaveCount(2);
  await expect(page.locator("#pins-count")).toHaveText("2/2");
  await expect(page.locator("#pin-add")).toBeDisabled();
  await expect(page.locator(".pin-card")).toContainText(["로봇", "전화기"]);
  await expect(page.locator(".pin-card").first()).toContainText("활성 음량");
  const pinPlay = page.locator("[data-pin-play]").first();
  await pinPlay.click();
  await expect(page.locator("#play-status-text")).toContainText("재생 중: 로봇");
  await expect(pinPlay).toHaveAttribute("aria-pressed", "true");
  // Clicking the same pin again stops playback immediately (independent of audio clock).
  await pinPlay.click();
  await expect(page.locator("#play-status-text")).toHaveText("아직 재생하지 않았어요");
  await page.locator("[data-pin-remove]").first().click();
  await expect(page.locator(".pin-card")).toHaveCount(1);
  await expect(page.locator("#pin-add")).toBeEnabled();

  // Trimming updates the clip length, clears result and pins, and can be undone.
  await page.locator("#trim-panel summary").click();
  await setRange(page, "#trim-start", "0.5");
  await setRange(page, "#trim-end", "1.5");
  await expect(page.locator("#trim-current")).toContainText("현재 1.0초 사용");
  await page.locator("#trim-apply").click();
  await expect(page.locator("#meta-original-duration")).toContainText("원본 1.0초");
  await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
  await expect(page.locator("#quick-presets")).toBeHidden();
  await expect(page.locator(".pin-card")).toHaveCount(0);
  await expect(page.locator("#pins-count")).toHaveText("0/2");
  await expect(page.locator("#trim-reset")).toBeVisible();
  await page.locator("#trim-reset").click();
  await expect(page.locator("#meta-original-duration")).toContainText("원본 2.4초");
  await expect(page.locator("#trim-reset")).toBeHidden();
});

/* ------------------------------------------------------------------ */
/* 2. Lab advanced panel, named recipes, visual-only, stereo beta       */
/* ------------------------------------------------------------------ */

test("lab advanced effects, named recipes, visual-only mode and stereo WAV", async ({ page }) => {
  test.setTimeout(60_000);
  const wavPath = writeWav("lab-plus.wav", 1.6);
  await page.goto(BASE_URL + "/#/home");
  await uploadAudio(page, wavPath);
  await page.locator('.result-head__actions a[href="#/lab"]').click();
  await expect(page.locator("#lab-rate")).toBeVisible();

  // Advanced effects panel is folded until opened and counts active extra effects.
  await expect(page.locator("#lab-advanced")).not.toHaveAttribute("open", "");
  await page.locator("#lab-advanced summary").click();
  await expect(page.locator("#lab-advanced")).toHaveAttribute("open", "");
  await setRange(page, "#adv-highpass", "40");
  await expect(page.locator("#out-adv-highpass")).not.toHaveText("끔");
  await expect(page.locator("#adv-count")).toContainText(/[1-9]\d*개 사용 중/);
  const shareBeforeClear = await page.locator("#lab-share-url").inputValue();
  expect(shareBeforeClear).toMatch(/#fx=/);
  await page.locator("#adv-clear").click();
  await expect(page.locator("#out-adv-highpass")).toHaveText("끔");
  await expect(page.locator("#adv-count")).toHaveText("0개 사용 중");

  // Named recipes persist in their own key, load, and delete.
  await setRange(page, "#lab-rate", "1.3");
  await page.locator("#lab-my-name").fill("우리 모둠 로봇");
  await page.locator("#lab-my-save").click();
  await expect(page.locator(".my-preset-row")).toHaveCount(1);
  const stored = await page.evaluate(() => localStorage.getItem("voice-lab:v1:myPresets") || "");
  expect(stored).toContain("우리 모둠 로봇");
  expect(stored).toContain('"rate":1.3');
  expect(stored).not.toContain("audio");

  await setRange(page, "#lab-rate", "0.8");
  await expect(page.locator("#out-rate")).toHaveText("0.80×");
  await page.locator(".my-preset-row button:has-text('불러오기')").click();
  await expect(page.locator("#lab-rate")).toHaveValue("1.3");
  await expect(page.locator("#out-rate")).toHaveText("1.30×");

  await page.locator('.site-nav__link[data-nav="home"]').click();
  await page.locator('.site-nav__link[data-nav="lab"]').click();
  await expect(page.locator(".my-preset-row")).toHaveCount(1);
  await expect(page.locator(".my-preset-row")).toContainText("우리 모둠 로봇");
  await page.locator(".my-preset-row button:has-text('삭제')").click();
  await expect(page.locator(".my-preset-row")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("voice-lab:v1:myPresets") || "")).not.toContain("우리 모둠 로봇");

  // Apply the recipe and return to the result screen.
  await page.locator("#lab-apply").click();
  await expect(page).toHaveURL(/#\/result$/);
  await expect(page.locator("#result-title")).toContainText("실험실 설정");

  // Visual-only mode hides playback controls and explains why; WAV stays available.
  await page.locator("#open-settings").click();
  await expect(page.locator("#settings-title")).toBeFocused();
  await page.locator("#settings-visual-only").check();
  await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();
  await expect(page.locator("#settings-dialog")).not.toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-visual-only", "true");
  await expect(page.locator(".ab-panel .visual-only-note")).toBeVisible();
  await expect(page.locator("#play-original")).toBeHidden();
  await expect(page.locator("#play-result")).toBeHidden();
  await expect(page.locator("#download-wav")).toBeEnabled();

  // Turning visual-only off and enabling stereo beta renders a two-channel WAV.
  await page.locator("#open-settings").click();
  await page.locator("#settings-visual-only").uncheck();
  await page.locator("#settings-stereo").check();
  await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();
  await applyPreset(page, "chorus", "합창");
  await expect(page.locator("#loudness-note")).toContainText("스테레오 2채널");
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#download-wav").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^voice-lab_chorus_stereo_\d{8}_\d{4}\.wav$/);
  const stereoPath = test.info().outputPath("stereo.wav");
  await download.saveAs(stereoPath);
  const wav = fs.readFileSync(stereoPath);
  expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(wav.readUInt16LE(20)).toBe(1); // PCM format tag duplicated by encoder header
  expect(wav.readUInt16LE(22)).toBe(2); // channels
  expect(wav.readUInt32LE(24)).toBe(44100);
  expect(wav.readUInt32LE(28)).toBe(44100 * 4);
  expect(wav.readUInt16LE(32)).toBe(4);
  expect(wav.readUInt16LE(34)).toBe(16);
  expect(wav.readUInt32LE(40)).toBe(wav.length - 44);
});

/* ------------------------------------------------------------------ */
/* 3. Long-file guard, missions, classroom mode and English switch     */
/* ------------------------------------------------------------------ */

test("long file guard, inquiry mission note PNG, classroom timer and English switch", async ({ page }) => {
  test.setTimeout(70_000);

  // 310 seconds at 8kHz fits the 20MB limit. Files over 5 minutes now open a range picker.
  const longPath = writeWav("over-five-minutes.wav", 310, { sampleRate: 8000 });
  expect(fs.statSync(longPath).size).toBeLessThan(20 * 1024 * 1024);
  await page.goto(BASE_URL + "/#/home");
  await page.setInputFiles("#global-file-input", [longPath]);
  await expect(page.locator("#long-file-dialog")).toBeVisible({ timeout: 12_000 });
  await page.locator("#long-file-start").fill("60");
  await expect(page.locator("#long-file-output")).toContainText("1:00");
  await page.locator("#long-file-confirm").click();
  await expect(page).toHaveURL(/#\/result$/, { timeout: 15_000 });
  await expect(page.locator("#result-warnings")).toContainText("긴 파일");
  await expect(page.locator("#result-warnings")).toContainText("1:00~1:10");
  await expect(page.locator("#meta-original-duration")).toContainText("원본 10.0초");
  // Switching to a new file loads the result workspace; reset for the next scenario.
  await page.goto(BASE_URL + "/#/home");
  await page.reload();
  await expect(page.locator("#home-record-btn")).toBeVisible();

  // Missions: four cards, starting recipe arrives in the Lab, notes survive navigation.
  await page.goto(BASE_URL + "/#/missions");
  await expect(page.locator(".mission-card")).toHaveCount(4);
  await page.locator("[data-mission-lab]").first().click();
  await expect(page).toHaveURL(/#\/lab$/);
  await expect(page.locator("#lab-banner")).toBeVisible();
  await page.goto(BASE_URL + "/#/missions");
  await page.locator("#note-observed").fill("다람쥐는 파형이 짧고 촘촘해졌어요.");
  await page.locator("#note-numbers").fill("2.4초 → 1.4초");
  await page.locator("#note-learned").fill("빠르게 하면 높이와 길이가 함께 변해요.");
  const pngPromise = page.waitForEvent("download");
  await page.locator("#note-png").click();
  const pngDownload = await pngPromise;
  expect(pngDownload.suggestedFilename()).toMatch(/^voice-lab_mission-note_\d{8}_\d{4}\.png$/);
  const notePath = test.info().outputPath("mission-note.png");
  await pngDownload.saveAs(notePath);
  const png = fs.readFileSync(notePath);
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(png.length).toBeGreaterThan(8000);
  await expect(page.locator("#mission-print")).toContainText("다람쥐는 파형이 짧고 촘촘해졌어요.");
  await page.locator('.site-nav__link[data-nav="home"]').click();
  await page.locator("#open-updates").click();
  await expect(page.locator("#updates-list .update-entry").first()).toBeVisible();
  await page.locator("#updates-dialog [data-close-dialog]").first().click();
  await page.goto(BASE_URL + "/#/missions");
  await expect(page.locator("#note-observed")).toHaveValue("다람쥐는 파형이 짧고 촘촘해졌어요.");

  // Classroom mode: hides header, runs the 40-minute timer, jumps steps and resets.
  await page.goto(BASE_URL + "/#/classroom");
  await expect(page.locator("body")).toHaveAttribute("data-classroom", "true");
  await expect(page.locator("#site-header")).toBeHidden();
  await expect(page.locator("#classroom-clock")).toHaveText("00:00");
  await expect(page.locator(".classroom-step-btn")).toHaveCount(6);
  await page.locator("#classroom-toggle").click();
  await expect(page.locator("#classroom-clock")).not.toHaveText("00:00", { timeout: 2500 });
  await expect(page.locator("#classroom-toggle-label")).toHaveText("일시정지");
  await page.locator(".classroom-step-btn").nth(2).click();
  await expect(page.locator("#classroom-step-time")).toHaveText("STEP 3/6 · 12–22분");
  await expect(page.locator("#classroom-clock")).toHaveText(/12:0\d/);
  await page.locator("#classroom-reset").click();
  await expect(page.locator("#classroom-clock")).toHaveText("00:00");
  await expect(page.locator("#classroom-status")).toHaveText("시작 전");
  await page.goto(BASE_URL + "/#/home");
  await expect(page.locator("body")).not.toHaveAttribute("data-classroom", "true");

  // English mode rebuilds the shell and views, persists, and localises content.
  await page.locator("#open-settings").click();
  await page.locator("label.segment:has(#settings-lang-en)").click();
  await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".site-nav__link[data-nav='lab']")).toContainText("Workbench");
  await expect(page.locator("#hero-title")).toContainText("Ten seconds of voice");
  expect(await page.title()).toBe("Voice Lab");
  await page.goto(BASE_URL + "/#/result");
  await expect(page.locator("#empty-title")).toHaveText("No voice is ready yet");
  await page.goto(BASE_URL + "/#/quiz");
  await expect(page.locator(".quiz-card").first()).toContainText("What happens when the playback rate is raised");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("voice-lab:v1:settings") || "{}").language)).toBe("en");
});
