import { expect, test, type Page } from "@playwright/test";

const BASE_URL = "http://127.0.0.1:4173";

test.use({ reducedMotion: "reduce" });

function makeWav(seconds: number, freq = 220): Buffer {
  const sampleRate = 44100;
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
  for (let i = 0; i < frames; i += 1) {
    const t = i / sampleRate;
    const env = Math.min(1, t * 12, (seconds - t) * 12);
    const sample = (Math.sin(2 * Math.PI * freq * t) * 0.7 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.2) * env * 0.55;
    buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), 44 + i * 2);
  }
  return buffer;
}

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  // The strict CSP blocks injected <style>, so remove transient nodes from the DOM instead.
  await page.evaluate(() => {
    document.querySelectorAll(".sw-update-banner, .toast").forEach((node) => node.remove());
  });
  await page.waitForTimeout(120);
}

test.describe("visual regression snapshots (Chromium)", () => {
  test("home desktop", async ({ browserName, page }) => {
    test.skip(browserName !== "chromium", "Visual baselines are kept for Chromium only");
    await page.goto(BASE_URL + "/?visual=home#/home");
    await expect(page.locator("#home-record-btn")).toBeVisible();
    await stabilize(page);
    await expect(page).toHaveScreenshot("home-desktop.png", { maxDiffPixelRatio: 0.02 });
  });

  test("result workbench with transformed clip", async ({ browserName, page }) => {
    test.skip(browserName !== "chromium", "Visual baselines are kept for Chromium only");
    await page.goto(BASE_URL + "/?visual=result#/home");
    await page.setInputFiles("#global-file-input", {
      name: "visual-tone.wav",
      mimeType: "audio/wav",
      buffer: makeWav(2.2),
    });
    await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
    await page.locator('.preset-pick[data-preset="chipmunk"]').click();
    await expect(page.locator("#result-title")).toContainText("다람쥐");
    await expect(page.locator("#preset-picker")).toHaveAttribute("aria-busy", "false");
    await page.locator("#pin-add").click();
    await expect(page.locator(".pin-card")).toHaveCount(1);
    await stabilize(page);
    await expect(page).toHaveScreenshot("result-workbench.png", { maxDiffPixelRatio: 0.02 });
  });

  test("missions desktop", async ({ browserName, page }) => {
    test.skip(browserName !== "chromium", "Visual baselines are kept for Chromium only");
    await page.goto(BASE_URL + "/?visual=missions#/missions");
    await expect(page.locator(".mission-card").first()).toBeVisible();
    await stabilize(page);
    await expect(page).toHaveScreenshot("missions-desktop.png", { maxDiffPixelRatio: 0.02 });
  });

  test("classroom rotation desktop", async ({ browserName, page }) => {
    test.skip(browserName !== "chromium", "Visual baselines are kept for Chromium only");
    await page.goto(BASE_URL + "/?visual=classroom#/classroom");
    await expect(page.locator("#classroom-clock")).toHaveText("00:00");
    await page.locator('[data-classroom-mode="rotation"]').click();
    await expect(page.locator(".classroom-role")).toHaveCount(4);
    await stabilize(page);
    await expect(page).toHaveScreenshot("classroom-rotation.png", { maxDiffPixelRatio: 0.02 });
  });

  test("home mobile 320px", async ({ browserName, page }) => {
    test.skip(browserName !== "chromium", "Visual baselines are kept for Chromium only");
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto(BASE_URL + "/?visual=mobile#/home");
    await expect(page.locator("#home-record-btn")).toBeVisible();
    await stabilize(page);
    await expect(page).toHaveScreenshot("home-mobile-320.png", { maxDiffPixelRatio: 0.02 });
  });
});
