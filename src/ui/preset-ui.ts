import { presetChips, presetDescription, presetLabel } from "../domain/presets";
import type { EffectParams, Preset } from "../domain/types";
import { getLanguage } from "../i18n";
import { escapeHtml } from "./dom";
import { icon } from "./icons";

/**
 * Decorative signal strip for preset cards. Purely illustrative (hidden from
 * assistive tech); it is generated from the preset's real parameters so each
 * card has a distinct rhythm without loading any audio asset.
 */
export function signalTrace(params: EffectParams): string {
  const count = 41;
  const width = 164;
  const height = 40;
  const mid = height / 2;
  const rects: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const x = (i + 0.5) / count;
    const env = Math.pow(Math.sin(Math.PI * x), 0.62);
    const freq = 1.5 + (params.rate - 0.6) * 2.15;
    let wave = 0.25 + 0.75 * Math.abs(Math.sin(x * Math.PI * freq + 0.35) * Math.cos(x * Math.PI * 1.85 + params.rate));
    if (params.robotMix > 0.05) {
      wave *= 0.5 + 0.5 * Math.abs(Math.sin(i * (0.72 + params.robotMix * 0.95)));
    }
    if (params.chorusMix > 0.05) {
      wave = (wave + Math.abs(Math.sin(x * Math.PI * (freq + 0.9) + 1.1)) * 0.55) / 1.35;
    }
    let amp = env * wave;
    if (params.echoMix > 0.05 && x > 0.58) {
      const tailEnv = Math.exp(-(x - 0.58) * 5.5) * (0.35 + params.echoMix * 1.15);
      const tailWave = 0.3 + 0.7 * Math.abs(Math.sin(x * Math.PI * freq * 1.7));
      amp = Math.max(amp, tailEnv * tailWave * 0.85);
    }
    if (params.reverbMix > 0.05) {
      amp *= 0.82 + 0.18 * Math.sin(x * Math.PI * 3.1);
      if (x > 0.42) amp = Math.max(amp * 0.8, Math.exp(-(x - 0.42) * 3.1) * env * 0.42);
    }
    if (params.highpassHz > 600) amp *= i % 2 === 0 ? 1 : 0.72;
    const barH = Math.max(3, Math.min(height - 4, amp * (height - 6) + 3));
    const bx = (i / count) * width + (width / count) * 0.2;
    const bw = (width / count) * 0.6;
    rects.push(`<rect x="${bx.toFixed(2)}" y="${(mid - barH / 2).toFixed(2)}" width="${bw.toFixed(2)}" height="${barH.toFixed(2)}" rx="1.1"/>`);
  }

  return `<svg class="signal-trace" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="currentColor" aria-hidden="true" focusable="false">${rects.join("")}</svg>`;
}

/** Static preset card used on the home screen (not a control until a clip exists). */
export function presetCardHtml(preset: Preset, index: number): string {
  const channel = String(index + 1).padStart(2, "0");
  const language = getLanguage();
  const label = presetLabel(preset, language);
  return `
    <article class="preset-card" data-preset="${preset.id}">
      <div class="preset-card__top">
        <span class="preset-card__icon">${icon(preset.icon, 24)}</span>
        <span class="preset-card__ch">CH ${channel}</span>
      </div>
      <h3 class="preset-card__title">${escapeHtml(label)}</h3>
      <p class="preset-card__desc">${escapeHtml(presetDescription(preset, language))}</p>
      <div class="preset-card__trace">${signalTrace(preset.params)}</div>
      <ul class="preset-card__chips" aria-label="${escapeHtml(label)} ${language === "en" ? "key settings" : "핵심 설정"}">
        ${presetChips(preset, language).map((chip) => `<li>${escapeHtml(chip)}</li>`).join("")}
      </ul>
    </article>
  `;
}

/** Selectable preset button used on the result screen. */
export function presetPickHtml(preset: Preset, selected: boolean): string {
  const language = getLanguage();
  return `
    <button type="button" class="preset-pick" data-preset="${preset.id}" aria-pressed="${selected ? "true" : "false"}">
      <span class="preset-pick__icon">${icon(preset.icon, 21)}</span>
      <span class="preset-pick__body">
        <span class="preset-pick__label">${escapeHtml(presetLabel(preset, language))}</span>
        <span class="preset-pick__desc">${escapeHtml(presetDescription(preset, language))}</span>
      </span>
      <span class="preset-pick__check" aria-hidden="true">${icon("check", 16)}</span>
    </button>
  `;
}
