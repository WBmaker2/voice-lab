import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const BASE_URL = "http://127.0.0.1:4173";

async function audit(page: Page, label: string): Promise<void> {
  // Let WebKit flush style recalculation (active nav colours) before axe reads computed styles.
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.waitForTimeout(80);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const violations = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.slice(0, 4).map((node) => ({
      target: node.target.join(" "),
      summary: node.failureSummary,
    })),
  }));
  expect(violations, `axe violations on ${label}: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
}

test.describe("accessibility (axe, WCAG 2.1 A/AA)", () => {
  // Freeze entrance animations so axe measures the settled colours.
  test.use({ reducedMotion: "reduce" });

  test("home, settings dialog and updates dialog", async ({ page }) => {
    await page.goto(BASE_URL + "/#/home");
    await expect(page.locator("#home-record-btn")).toBeVisible();
    await audit(page, "home");

    await page.locator("#open-settings").click();
    await expect(page.locator("#settings-dialog")).toBeVisible();
    await audit(page, "settings dialog");
    await page.locator("#settings-dialog .settings-actions [data-close-dialog]").click();

    await page.locator("#open-updates").click();
    await expect(page.locator("#updates-list .update-entry").first()).toBeVisible();
    await audit(page, "updates dialog");
  });

  test("activity screens: quiz, class card, missions, classroom mode, lab and help", async ({ page }) => {
    test.setTimeout(60_000);
    for (const [route, ready, label] of [
      ["#/quiz", ".quiz-card", "quiz"],
      ["#/class", ".print-sheet", "class card"],
      ["#/missions", ".mission-card", "missions"],
      ["#/classroom", "#classroom-clock", "classroom mode"],
      ["#/lab", "#lab-rate", "lab"],
      ["#/help", "h1", "help"],
      ["#/duo", "#duo-merge-btn", "dialogue scene"],
    ] as const) {
      await page.goto(`${BASE_URL}/${route}`);
      await expect(page.locator(ready).first()).toBeVisible();
      await audit(page, label);
    }
  });

  test("result workbench with a transformed clip", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(BASE_URL + "/#/result");
    await expect(page.locator("#empty-title")).toBeVisible();
    await audit(page, "empty result");

    // Build a tiny WAV in the browser and feed it to the global file input.
    await page.evaluate(async () => {
      const sampleRate = 44100;
      const frames = sampleRate * 2;
      const bytes = new ArrayBuffer(44 + frames * 2);
      const view = new DataView(bytes);
      const writeAscii = (offset: number, text: string): void => {
        for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
      };
      writeAscii(0, "RIFF");
      view.setUint32(4, 36 + frames * 2, true);
      writeAscii(8, "WAVE");
      writeAscii(12, "fmt ");
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeAscii(36, "data");
      view.setUint32(40, frames * 2, true);
      for (let i = 0; i < frames; i += 1) {
        const sample = Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 0.5;
        view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
      }
      const file = new File([bytes], "axe-tone.wav", { type: "audio/wav" });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const input = document.getElementById("global-file-input") as HTMLInputElement;
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect(page.locator("#result-title")).toContainText("어떤 목소리로 바꿔 볼까요?");
    await audit(page, "result before preset");

    await page.locator('.preset-pick[data-preset="chipmunk"]').click();
    await expect(page.locator("#result-title")).toContainText("다람쥐");
    await page.locator("#pin-add").click();
    await expect(page.locator(".pin-card")).toHaveCount(1);
    await audit(page, "result after preset");
  });
});
