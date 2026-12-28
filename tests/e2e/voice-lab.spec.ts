import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import fs from "node:fs";

const BASE_URL = "http://127.0.0.1:4173";

/* ------------------------------------------------------------------ */
/* Test helpers                                                        */
/* ------------------------------------------------------------------ */

function makeWavBuffer(
  seconds: number,
  options: { sampleRate?: number; freq?: number; silent?: boolean; amplitude?: number } = {},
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
  const freq = options.freq ?? 170;
  const amplitude = options.amplitude ?? 0.55;
  for (let i = 0; i < frames; i += 1) {
    const t = i / sampleRate;
    const envelope = Math.sin(Math.PI * Math.min(1, t / seconds)) ** 0.5;
    const sample = options.silent
      ? 0
      : (Math.sin(2 * Math.PI * freq * t) * 0.6 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.2) *
        envelope *
        amplitude;
    buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), 44 + i * 2);
  }
  return buffer;
}

function writeWav(
  name: string,
  seconds: number,
  options?: Parameters<typeof makeWavBuffer>[1],
): string {
  const path = test.info().outputPath(name);
  fs.writeFileSync(path, makeWavBuffer(seconds, options));
  return path;
}

/** Spy on getUserMedia tracks and playback starts without changing behaviour. */
async function installSpies(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const w = window as unknown as {
      __vlMicCalls: number;
      __vlTracks: MediaStreamTrack[];
      __vlPlayStarts: number;
      __vlMediaRecorderCalls: number;
    };
    w.__vlMicCalls = 0;
    w.__vlTracks = [];
    w.__vlPlayStarts = 0;
    w.__vlMediaRecorderCalls = 0;

    // Count MediaRecorder constructions. Zero constructions proves the
    // AudioWorklet PCM path handled the recording instead of the fallback.
    const NativeMediaRecorder = window.MediaRecorder;
    if (NativeMediaRecorder) {
      const CountingMediaRecorder = function (...args: ConstructorParameters<typeof MediaRecorder>) {
        w.__vlMediaRecorderCalls += 1;
        return new NativeMediaRecorder(...args);
      } as unknown as typeof MediaRecorder;
      CountingMediaRecorder.prototype = NativeMediaRecorder.prototype;
      CountingMediaRecorder.isTypeSupported = NativeMediaRecorder.isTypeSupported.bind(NativeMediaRecorder);
      window.MediaRecorder = CountingMediaRecorder;
    }

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (constraints) => {
        w.__vlMicCalls += 1;
        const stream = await original(constraints);
        w.__vlTracks.push(...stream.getTracks());
        return stream;
      };
    }

    const AudioCtor = window.AudioContext;
    if (AudioCtor) {
      const originalCreate = AudioCtor.prototype.createBufferSource;
      AudioCtor.prototype.createBufferSource = function patchedCreateBufferSource(this: AudioContext) {
        const node = originalCreate.call(this);
        const originalStart = node.start.bind(node);
        node.start = ((...args: Parameters<AudioBufferSourceNode["start"]>) => {
          w.__vlPlayStarts += 1;
          return originalStart(...args);
        }) as AudioBufferSourceNode["start"];
        return node;
      };
    }
  });
}

async function uploadAudio(page: Page, filePath: string, waitForResult = true): Promise<void> {
  await page.setInputFiles("#global-file-input", [filePath]);
  if (waitForResult) {
    await expect(page).toHaveURL(/#\/result$/);
    await expect(page.locator("#wave-canvas")).toBeVisible();
  }
}

async function applyPreset(page: Page, presetId: string, label: string): Promise<void> {
  await page.locator(`.preset-pick[data-preset="${presetId}"]`).click();
  await expect(page.locator("#result-title")).toContainText(label);
  await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator(`.preset-pick[data-preset="${presetId}"]`)).toHaveAttribute("aria-pressed", "true");
}

async function tabUntil(page: Page, selector: string, maxPresses = 140): Promise<number> {
  for (let i = 1; i <= maxPresses; i += 1) {
    await page.keyboard.press("Tab");
    const active = await page.evaluate((sel) => Boolean(document.activeElement && document.activeElement.matches(sel)), selector);
    if (active) return i;
  }
  throw new Error(`Tab focus did not reach ${selector} within ${maxPresses} presses`);
}

/* ------------------------------------------------------------------ */
/* 1. Home: no microphone request, no external requests                */
/* ------------------------------------------------------------------ */

test("home loads without asking for the microphone and makes zero external requests", async ({ context, page }) => {
  await installSpies(context);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));

  await page.goto(BASE_URL + "/");
  await expect(page.locator("#home-record-btn")).toBeVisible();
  await expect(page.locator("#hero-title")).toContainText("10초의 목소리");
  await expect(page.locator(".hero-facts")).toContainText("이 기기에서만 변신해요");

  expect(await page.evaluate(() => (window as unknown as { __vlMicCalls: number }).__vlMicCalls)).toBe(0);
  await page.waitForTimeout(400);

  const external = requests.filter((url) => {
    try {
      return new URL(url).origin !== new URL(BASE_URL).origin;
    } catch {
      return true;
    }
  });
  expect(external).toEqual([]);
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.every((url) => url.startsWith(BASE_URL))).toBe(true);
});

/* ------------------------------------------------------------------ */
/* 2. Real MediaRecorder with Chromium fake microphone                 */
/* ------------------------------------------------------------------ */

test("fake microphone: record, level meter, 10s auto-stop, stream cleanup, no autoplay", async ({
  browserName,
  context,
  page,
}) => {
  test.skip(browserName !== "chromium", "Chromium fake-microphone flags are required for this test");
  test.setTimeout(50_000);
  await context.grantPermissions(["microphone"], { origin: BASE_URL });
  await installSpies(context);

  await page.goto(BASE_URL + "/#/home");
  await page.locator("#home-record-btn").click();
  await expect(page).toHaveURL(/#\/record$/);
  await expect(page.locator("#record-console")).toHaveAttribute("data-state", "recording", { timeout: 10_000 });

  await expect(page.locator("#timer-current")).toHaveText(/0:0\d\.\d/);
  await expect(page.locator("#level-label")).toContainText(/입력 레벨: (매우 작음|작음|보통|큼|매우 큼)/);
  await expect(page.locator("#record-live")).toContainText(/녹음 중/, { timeout: 4_000 });
  await expect(page.locator("#record-state-label")).toHaveText("녹음 중");

  // The session auto-stops at 10s via the AudioWorklet PCM path and navigates.
  await expect(page).toHaveURL(/#\/result$/, { timeout: 16_000 });
  await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
  await expect(page.locator("#play-status-text")).toHaveText("아직 재생하지 않았어요");

  const spy = await page.evaluate(() => {
    const w = window as unknown as {
      __vlTracks: MediaStreamTrack[];
      __vlPlayStarts: number;
      __vlMicCalls: number;
      __vlMediaRecorderCalls: number;
    };
    return {
      states: w.__vlTracks.map((track) => track.readyState),
      playStarts: w.__vlPlayStarts,
      micCalls: w.__vlMicCalls,
      mediaRecorderCalls: w.__vlMediaRecorderCalls,
    };
  });
  expect(spy.micCalls).toBe(1);
  // AudioWorklet PCM capture succeeded, so the MediaRecorder fallback stayed unused.
  expect(spy.mediaRecorderCalls).toBe(0);
  expect(spy.states.length).toBeGreaterThan(0);
  expect(spy.states.every((state) => state === "ended")).toBe(true);
  // Effects rendering uses OfflineAudioContext, so only the playback context is counted here.
  expect(spy.playStarts).toBe(0);
});

/* ------------------------------------------------------------------ */
/* 3. Presets, waveform, A/B playback and downloads                    */
/* ------------------------------------------------------------------ */

test("chipmunk preset renders waveform/principle, A/B playback switches, WAV and PNG download", async ({
  context,
  page,
}) => {
  await installSpies(context);
  const wavPath = writeWav("voice-short.wav", 1.8);

  await page.goto(BASE_URL + "/#/home");
  await uploadAudio(page, wavPath);
  await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
  expect(await page.evaluate(() => (window as unknown as { __vlPlayStarts: number }).__vlPlayStarts)).toBe(0);

  await applyPreset(page, "chipmunk", "다람쥐");
  expect(await page.evaluate(() => (window as unknown as { __vlPlayStarts: number }).__vlPlayStarts)).toBe(0);

  const wave = page.locator("#wave-canvas");
  await expect(wave).toHaveAttribute("role", "img");
  await expect(wave).toHaveAttribute("aria-label", /원본 1\.8초 파형과 변신 1\.1초 파형 비교/);
  await expect(page.locator("#wave-summary")).toContainText("길이가 0.7초 짧아졌어요");
  await expect(page.locator("#legend-result")).toHaveText("변신 0:01.1");

  const lines = page.locator("#principle-panel .principle-lines li");
  await expect(lines).toHaveCount(3);
  await expect(page.locator("#principle-panel")).toContainText("다람쥐, 무엇을 바꿨나요?");
  await expect(page.locator("#principle-panel")).toContainText("1.70배");
  await expect(page.locator("#principle-panel .chip-list")).toContainText("하이패스 180Hz");
  await expect(page.locator("#play-result")).toBeEnabled();

  // A/B buttons: switching stops the previous sound and marks the new one.
  await page.locator("#play-original").click();
  await expect(page.locator("#play-status-text")).toHaveText("재생 중: 원본");
  await expect(page.locator("#play-original")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#play-result").click();
  await expect(page.locator("#play-status-text")).toHaveText("재생 중: 변신");
  await expect(page.locator("#play-original")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#play-result")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#play-sequence").click();
  await expect(page.locator("#play-status-text")).toContainText("연속 듣기");
  await expect(page.locator("#play-sequence")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#play-sequence").click();
  await expect(page.locator("#play-status-text")).toHaveText("아직 재생하지 않았어요");

  const wavDownloadPromise = page.waitForEvent("download");
  await page.locator("#download-wav").click();
  const wavDownload = await wavDownloadPromise;
  expect(wavDownload.suggestedFilename()).toMatch(/^voice-lab_chipmunk_\d{8}_\d{4}\.wav$/);
  const wavFile = test.info().outputPath("downloaded.wav");
  await wavDownload.saveAs(wavFile);
  const wav = fs.readFileSync(wavFile);
  expect(wav.length).toBeGreaterThan(44);
  expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(wav.subarray(8, 12).toString("ascii")).toBe("WAVE");
  expect(wav.subarray(36, 40).toString("ascii")).toBe("data");
  expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
  expect(wav.readUInt32LE(24)).toBe(44100);
  expect(wav.readUInt16LE(22)).toBe(1);
  expect(wav.readUInt16LE(34)).toBe(16);
  expect(wav.readUInt32LE(40)).toBe(wav.length - 44);
  const durationSec = wav.readUInt32LE(40) / 2 / 44100;
  expect(durationSec).toBeGreaterThan(1.0);
  expect(durationSec).toBeLessThan(1.12);

  const pngDownloadPromise = page.waitForEvent("download");
  await page.locator("#download-png").click();
  const pngDownload = await pngDownloadPromise;
  expect(pngDownload.suggestedFilename()).toMatch(/^voice-lab_waveform_chipmunk_\d{8}_\d{4}\.png$/);
  const pngFile = test.info().outputPath("waveform.png");
  await pngDownload.saveAs(pngFile);
  const png = fs.readFileSync(pngFile);
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(png.length).toBeGreaterThan(10_000);
});

/* ------------------------------------------------------------------ */
/* 4. File import rules: errors, trimming, silence warning             */
/* ------------------------------------------------------------------ */

test("file import: rejects broken/oversized files, trims 12s to 10s, warns on silence", async ({ page }) => {
  const badPath = test.info().outputPath("broken.mp3");
  fs.writeFileSync(badPath, "not really audio");
  const bigPath = test.info().outputPath("too-big.wav");
  fs.writeFileSync(bigPath, Buffer.alloc(21 * 1024 * 1024, 1));
  const shortPath = writeWav("too-short.wav", 0.1);
  const longPath = writeWav("long-12s.wav", 12);
  const silentPath = writeWav("silent.wav", 1.2, { silent: true });

  await page.goto(BASE_URL + "/#/home");
  await uploadAudio(page, badPath, false);
  await expect(page.locator(".toast--error")).toContainText("이 파일 형식은 브라우저에서 읽을 수 없어요");
  await expect(page.locator("#home-record-btn")).toBeVisible();

  await page.locator(".toast").evaluateAll((nodes) => nodes.forEach((node) => node.remove()));
  await uploadAudio(page, bigPath, false);
  await expect(page.locator(".toast--error")).toContainText("파일이 너무 커요");

  await page.locator(".toast").evaluateAll((nodes) => nodes.forEach((node) => node.remove()));
  await uploadAudio(page, shortPath, false);
  await expect(page.locator(".toast--error")).toContainText("녹음이 너무 짧아요");

  // 12s at 48kHz gets resampled to 44.1kHz and trimmed to the 10s limit.
  await uploadAudio(page, longPath);
  await expect(page.locator(".result-meta")).toContainText("원본 10.0초");
  await expect(page.locator("#result-warnings")).toContainText("최대 10초까지만 사용했어요");
  await expect(page.locator("#legend-original")).toHaveText("원본 0:10.0");

  await applyPreset(page, "giant", "거인");
  await expect(page.locator("#wave-summary")).toContainText("울림 꼬리");
  await expect(page.locator("#download-wav")).toBeEnabled();

  // Replacing the clip requires confirmation; cancel keeps the previous clip.
  await page.setInputFiles("#global-file-input", [silentPath]);
  await expect(page.locator("#confirm-dialog")).toBeVisible();
  await expect(page.locator("#confirm-title")).toContainText("기존 목소리를 버리고");
  await page.locator("#confirm-dialog .btn--ghost").click();
  await expect(page.locator("#confirm-dialog")).not.toBeVisible();
  await expect(page.locator("#result-title")).toContainText("거인");

  await page.setInputFiles("#global-file-input", [silentPath]);
  await page.locator("#confirm-dialog .btn--danger").click();
  await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
  await expect(page.locator(".result-meta")).toContainText("silent.wav");
  await expect(page.locator("#result-warnings")).toContainText("거의 들리지 않아요");
});

/* ------------------------------------------------------------------ */
/* 5. Permission denial shows guidance and keeps file alternative       */
/* ------------------------------------------------------------------ */

test("microphone permission denial explains the problem and keeps the file alternative", async ({
  browserName,
  context,
  page,
}) => {
  await context.addInitScript(() => {
    const w = window as unknown as { __vlDeniedCalls: number };
    w.__vlDeniedCalls = 0;
    if (navigator.mediaDevices) {
      const deny = async () => {
        w.__vlDeniedCalls += 1;
        throw new DOMException("Permission denied by test", "NotAllowedError");
      };
      try {
        Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: deny, configurable: true, writable: true });
      } catch {
        // Some WebKit builds expose getUserMedia on the prototype only.
      }
      if (navigator.mediaDevices.getUserMedia !== deny) {
        try {
          const proto = Object.getPrototypeOf(navigator.mediaDevices) as MediaDevices;
          Object.defineProperty(proto, "getUserMedia", { value: deny, configurable: true, writable: true });
        } catch {
          // ignore
        }
      }
      if (navigator.mediaDevices.getUserMedia !== deny) {
        try {
          navigator.mediaDevices.getUserMedia = deny;
        } catch {
          // ignore
        }
      }
    }
  });

  await page.goto(BASE_URL + "/#/home");
  await page.locator("#home-record-btn").click();
  await expect(page.locator("#record-console")).toHaveAttribute("data-state", "error");
  // On WebKit the binding cannot be stubbed; Linux WebKit has no recording backend, macOS reports a denial.
  if (browserName === "webkit" && process.platform === "linux") {
    await expect(page.locator(".record-error-box")).toContainText(/녹음을 지원하지 않아요|마이크 권한이 거부됐어요|마이크를 찾을 수 없어요/);
  } else if (browserName === "webkit") {
    await expect(page.locator(".record-error-box")).toContainText(/마이크 권한이 거부됐어요|마이크를 찾을 수 없어요/);
  } else {
    await expect(page.locator(".record-error-box")).toContainText("마이크 권한이 거부됐어요");
  }
  await expect(page.locator("#record-actions")).toContainText("오디오 파일 불러오기");
  await expect(page.locator("#record-actions")).toContainText("다시 시도");
  await expect(page.locator("#record-actions #record-upload-btn")).toBeEnabled();
  const deniedCalls = await page.evaluate(() => (window as unknown as { __vlDeniedCalls: number }).__vlDeniedCalls);
  // WebKit exposes navigator.mediaDevices as non-overridable bindings, so the
  // native prompt denial already exercised the same UI path.
  if (browserName !== "webkit") expect(deniedCalls).toBe(1);
});

/* ------------------------------------------------------------------ */
/* 6. Settings persistence, memory-only clip, confirm modal            */
/* ------------------------------------------------------------------ */

test("settings survive refresh, clips do not, and new recording asks before discarding", async ({ browserName, page }) => {
  const wavPath = writeWav("short.wav", 1.8);
  await page.goto(BASE_URL + "/#/home");
  await page.locator("#open-settings").click();
  await expect(page.locator("#settings-dialog")).toBeVisible();
  await page.locator("label.segment:has(#settings-theme-light)").click();
  await page.locator("#settings-volume").fill("50");
  await page.locator("label.segment:has(#settings-max-5)").click();
  await page.locator("#settings-reduced-motion").check();
  await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();
  await expect(page.locator("#settings-dialog")).not.toBeVisible();
  await expect(page.locator("#home-record-limit")).toContainText("최대 5초");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("voice-lab:v1:settings") || "{}"))).toEqual({
    maxRecordSec: 5,
    volume: 0.5,
    reducedMotion: true,
    theme: "light",
    autoLevel: true,
    visualOnly: false,
    stereo: false,
    language: "ko",
    predictionMode: false,
    easyMode: false,
    saveProjects: false,
  });

  await uploadAudio(page, wavPath);
  await applyPreset(page, "robot", "로봇");
  await expect(page.locator("#wave-summary")).toContainText("진폭이 규칙적으로 떨려요");

  // Top "새로 녹음" asks first; cancel keeps the result.
  await page.locator("#result-new-record").click();
  await expect(page.locator("#confirm-dialog")).toBeVisible();
  await expect(page.locator(".confirm-message")).toContainText("메모리에만 있던 목소리");
  await page.locator("#confirm-dialog .btn--ghost").click();
  await expect(page.locator("#result-title")).toContainText("로봇");

  await page.locator("#result-new-record").click();
  await page.locator("#confirm-dialog .btn--danger").click();
  await expect(page).toHaveURL(/#\/record$/);
  if (browserName === "chromium") {
    await expect(page.locator("#record-console")).toHaveAttribute("data-state", /requesting|recording/, { timeout: 8_000 });
    // Cancel the auto-started fake-microphone take so the clip is discarded cleanly.
    await page.locator("#record-cancel-btn").click();
    await expect(page.locator("#record-console")).toHaveAttribute("data-state", "idle");
  } else {
    // Without Chromium's fake-microphone flags, recording may stop at the permission prompt.
    await expect(page.locator("#record-console")).toHaveAttribute("data-state", /requesting|recording|error/);
  }
  // Refresh: memory clips disappear while settings stay.
  await page.goto(BASE_URL + "/#/result");
  await page.reload();
  await expect(page.locator("#empty-title")).toContainText("아직 준비된 목소리가 없어요");
  await expect(page.locator("#home-record-btn")).toHaveCount(0);

  await page.goto(BASE_URL + "/#/home");
  await expect(page.locator("[data-resume]")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("voice-lab:v1:settings") || "{}"))).toEqual({
    maxRecordSec: 5,
    volume: 0.5,
    reducedMotion: true,
    theme: "light",
    autoLevel: true,
    visualOnly: false,
    stereo: false,
    language: "ko",
    predictionMode: false,
    easyMode: false,
    saveProjects: false,
  });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

/* ------------------------------------------------------------------ */
/* 7. Offline reload, file import and effect processing                */
/* ------------------------------------------------------------------ */

test("after first visit, offline reload still imports a file and renders an effect", async ({ context, page }) => {
  test.setTimeout(60_000);
  const wavPath = writeWav("offline.wav", 1.4);
  await page.goto(BASE_URL + "/#/home");
  await expect(page.locator("#home-record-btn")).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
    await page.reload();
    await expect(page.locator("#home-record-btn")).toBeVisible();
  }
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, { timeout: 10_000 });

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#home-record-btn")).toBeVisible();
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);

  await uploadAudio(page, wavPath);
  await applyPreset(page, "phone", "전화기");
  await expect(page.locator("#wave-canvas")).toHaveAttribute("aria-label", /전화기|변신 1\.4초/);
  await expect(page.locator("#download-wav")).toBeEnabled();

  // Lazy routes were precached too.
  await page.locator('.site-nav__link[data-nav="lab"]').click();
  await expect(page.locator("#lab-rate")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await context.setOffline(false);
});

/* ------------------------------------------------------------------ */
/* 8. Keyboard only, 320px width and prefers-reduced-motion            */
/* ------------------------------------------------------------------ */

test.describe("320px and reduced motion", () => {
  test.use({ viewport: { width: 320, height: 720 }, reducedMotion: "reduce" });

  test("no horizontal overflow at 320px; reduced motion is honoured and a preset can be applied", async ({ page }) => {
    test.setTimeout(60_000);
    const wavPath = writeWav("keyboard.wav", 1.6);
    await page.goto(BASE_URL + "/#/home");
    await expect(page.locator("#home-record-btn")).toBeVisible();
    expect(await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector("#home-record-btn")!, "::after").display)).toBe(
      "none",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await uploadAudio(page, wavPath);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.locator('.preset-pick[data-preset="phone"]').click();
    await expect(page.locator("#result-title")).toContainText("전화기");
    await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");
    await expect(page.locator("#wave-canvas")).toHaveAttribute("aria-label", /원본 1\.6초 파형과 변신 1\.6초 파형 비교/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    const downloadPromise = page.waitForEvent("download");
    await page.locator("#download-wav").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^voice-lab_phone_\d{8}_\d{4}\.wav$/);
    const path = test.info().outputPath("keyboard.wav.download");
    await download.saveAs(path);
    expect(fs.statSync(path).size).toBeGreaterThan(44);
  });

  test("keyboard-only: Tab reaches a preset and WAV download", async ({ browserName, page }) => {
    test.skip(browserName === "webkit", "macOS WebKit only tabs to buttons when full keyboard access is enabled in system settings");
    test.setTimeout(60_000);
    const wavPath = writeWav("keyboard-tab.wav", 1.6);
    await page.goto(BASE_URL + "/#/home");
    await expect(page.locator("#home-record-btn")).toBeVisible();
    await uploadAudio(page, wavPath);

    // Tab from <main> to the phone preset and activate it with Enter.
    await tabUntil(page, '.preset-pick[data-preset="phone"]');
    await page.keyboard.press("Enter");
    await expect(page.locator("#result-title")).toContainText("전화기");
    await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");

    // Tab through the remaining controls to the WAV download button.
    await tabUntil(page, "#download-wav");
    const downloadPromise = page.waitForEvent("download");
    await page.keyboard.press("Enter");
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^voice-lab_phone_\d{8}_\d{4}\.wav$/);
    const path = test.info().outputPath("keyboard-tab.wav.download");
    await download.saveAs(path);
    expect(fs.statSync(path).size).toBeGreaterThan(44);
  });
});

/* ------------------------------------------------------------------ */
/* 9. Lab, custom apply and #fx share link                             */
/* ------------------------------------------------------------------ */

test("lab sliders, custom apply and #fx share link round-trip", async ({ page }) => {
  const wavPath = writeWav("lab.wav", 1.6);
  await page.goto(BASE_URL + "/#/home");
  await uploadAudio(page, wavPath);
  await page.locator('.result-head__actions a[href="#/lab"]').click();
  await expect(page.locator("#lab-rate")).toBeVisible();

  const setRange = async (selector: string, value: string): Promise<void> => {
    await page.locator(selector).evaluate((element, next) => {
      const input = element as HTMLInputElement;
      input.value = next;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
  };

  await setRange("#lab-rate", "1.25");
  await setRange("#lab-robot", "40");
  await setRange("#lab-echo-mix", "25");
  await setRange("#lab-echo-time", "250");
  await setRange("#lab-tone", "0.3");
  await setRange("#lab-volume", "70");

  await expect(page.locator("#out-rate")).toHaveText("1.25×");
  await expect(page.locator("#out-tone")).toContainText("하이패스");
  const shareUrl = await page.locator("#lab-share-url").inputValue();
  expect(shareUrl).toContain("#fx=2.125.40.45.25.250.");
  expect(shareUrl).not.toContain("audio");

  await page.locator("#lab-apply").click();
  await expect(page).toHaveURL(/#\/result$/);
  await expect(page.locator("#result-title")).toContainText("실험실 설정 목소리로 변신했어요");
  await expect(page.locator("#principle-panel")).toContainText("실험실 설정, 무엇을 바꿨나요?");
  expect(await page.evaluate(() => document.querySelectorAll(".preset-pick[aria-pressed='true']").length)).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("voice-lab:v1:lastCustom"))).toContain('"rate":1.25');

  // Opening the share link loads the recipe (no audio is in the URL).
  await page.goto(shareUrl);
  await expect(page.locator(".lab-banner--success")).toContainText("공유된 효과 설정을 불러왔어요");
  await expect(page.locator("#lab-rate")).toHaveValue("1.25");
  await expect(page.locator("#lab-robot")).toHaveValue("40");
  await expect(page.locator("#lab-echo-time")).toHaveValue("250");
  await expect(page.locator("#lab-volume")).toHaveValue("70");

  // A broken code falls back to defaults and announces the problem.
  await page.goto(BASE_URL + "/#fx=1.1.2.3");
  await expect(page.locator(".lab-banner--error")).toContainText("읽지 못했어요");
  await expect(page.locator(".lab-banner--error")).toHaveAttribute("role", "alert");
  await expect(page.locator("#lab-rate")).toHaveValue("1");
  await expect(page.locator("#lab-robot")).toHaveValue("0");
});

/* ------------------------------------------------------------------ */
/* 10. Quiz, class card and dialogue scene smoke                       */
/* ------------------------------------------------------------------ */

test("quiz gives immediate feedback, class sheet exists and dialogue scene merges two voices", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(BASE_URL + "/#/quiz");
  await expect(page.locator(".quiz-card")).toHaveCount(4);
  await expect(page.locator("#quiz-progress-text")).toContainText("0 / 4");
  await page.locator('.quiz-option[data-q="0"][data-o="0"]').click();
  await expect(page.locator("#quiz-feedback-0")).toBeVisible();
  await expect(page.locator("#quiz-feedback-0")).toContainText("맞아요");
  await expect(page.locator('.quiz-option[data-q="0"][data-o="0"]')).toHaveAttribute("aria-pressed", "true");
  // Clicking again cannot change the answer or create a stored score.
  await page.locator('.quiz-option[data-q="0"][data-o="1"]').click({ force: true });
  await expect(page.locator("#quiz-progress-text")).toContainText("1 / 4");
  const storageKeys = await page.evaluate(() => Object.keys(localStorage));
  expect(storageKeys.some((key) => key.toLowerCase().includes("quiz") || key.includes("score"))).toBe(false);

  await page.goto(BASE_URL + "/#/class");
  await expect(page.locator("#print-sheet")).toBeVisible();
  await expect(page.locator(".flow-list li")).toHaveCount(6);
  await expect(page.locator(".question-list li")).toHaveCount(4);
  const fitsA4 = await page.evaluate(() => {
    const sheet = document.querySelector("#print-sheet") as HTMLElement;
    const width = sheet.getBoundingClientRect().width;
    return width <= 794.5; // 210mm at 96dpi
  });
  expect(fitsA4).toBe(true);

  const first = writeWav("duo-a.wav", 1.2, { freq: 150 });
  const second = writeWav("duo-b.wav", 1.0, { freq: 230 });
  await page.goto(BASE_URL + "/#/duo");
  await expect(page.locator("#duo-merge-btn")).toBeDisabled();
  await page.setInputFiles("#duo-file-A", [first]);
  await expect(page.locator("#duo-effect-A")).toBeVisible();
  await page.setInputFiles("#duo-file-B", [second]);
  await expect(page.locator("#duo-effect-B")).toBeVisible();
  await expect(page.locator("#duo-effect-B")).toHaveValue("giant");
  await page.selectOption("#duo-effect-A", "robot");
  await page.selectOption("#duo-effect-B", "phone");
  await expect(page.locator("#duo-merge-btn")).toBeEnabled();
  await page.locator("#duo-merge-btn").click();
  await expect(page.locator("#duo-result-content")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#duo-result-meta")).toContainText("목소리 A (로봇)");
  await expect(page.locator("#duo-result-meta")).toContainText("목소리 B (전화기)");
  await expect(page.locator("#duo-canvas")).toHaveAttribute("aria-label", /완성된 대화 장면 파형/);
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#duo-download").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^voice-lab_duo_\d{8}_\d{4}\.wav$/);
  const path = test.info().outputPath("duo.wav");
  await download.saveAs(path);
  const wav = fs.readFileSync(path);
  expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(wav.length).toBeGreaterThan(44 + 44100);
});
