import { computePeaks } from "../domain/peaks";
import { formatSeconds } from "../domain/format";

export type WaveformCardPalette = {
  accent: string;
  bg: string;
  panel: string;
  ink: string;
  muted: string;
  line: string;
  original: string;
};

export type WaveformCardData = {
  title: string;
  originalDurationSec: number;
  resultDurationSec: number;
  original: AudioBuffer;
  result: AudioBuffer;
  explanation: string[];
  chips: string[];
  footer?: string;
};

const CARD_W = 1200;
const CARD_H = 900;

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  const pushCurrent = (): void => {
    if (current) lines.push(current);
    current = "";
  };
  for (const word of words) {
    const attempt = current ? `${current} ${word}` : word;
    if (ctx.measureText(attempt).width <= maxWidth) {
      current = attempt;
      continue;
    }
    if (current) {
      pushCurrent();
      if (lines.length >= maxLines) break;
    }
    if (ctx.measureText(word).width <= maxWidth) {
      current = word;
    } else {
      // Very long token: break character by character.
      let chunk = "";
      for (const char of Array.from(word)) {
        if (ctx.measureText(chunk + char).width > maxWidth && chunk) {
          lines.push(chunk);
          chunk = "";
          if (lines.length >= maxLines) break;
        }
        chunk += char;
      }
      current = chunk;
      if (lines.length >= maxLines) break;
    }
  }
  pushCurrent();
  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    let last = trimmed[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    trimmed[maxLines - 1] = `${last}…`;
    return trimmed;
  }
  return lines;
}

function drawLane(
  ctx: CanvasRenderingContext2D,
  buffer: AudioBuffer,
  label: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  palette: WaveformCardPalette,
  alpha: number,
): void {
  const padX = 18;
  const plotW = w - padX * 2;
  const center = y + h / 2 + 8;
  const maxAmp = h / 2 - 22;

  ctx.save();
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + padX, center + 0.5);
  ctx.lineTo(x + padX + plotW, center + 0.5);
  for (let q = 0; q <= 8; q += 1) {
    const gx = x + padX + (plotW * q) / 8 + 0.5;
    ctx.moveTo(gx, y + 8);
    ctx.lineTo(gx, y + h - 8);
  }
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.font = '700 16px "Space Mono", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  ctx.textBaseline = "top";
  ctx.fillStyle = color;
  ctx.fillText(label, x + padX + 2, y + 8);
  ctx.restore();

  const peaks = computePeaks(buffer, 190);
  const buckets = peaks.min.length;
  const step = plotW / buckets;
  const barW = Math.max(2, step * 0.66);
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < buckets; i += 1) {
    const cx = x + padX + (i + 0.5) * step;
    const top = center + peaks.min[i] * maxAmp;
    const bottom = center + peaks.max[i] * maxAmp;
    ctx.fillRect(cx - barW / 2, top, barW, Math.max(1.6, bottom - top));
  }
  ctx.restore();
}

/** Render the shareable waveform card into a 1200×900 canvas (pure drawing). */
export function drawWaveformCard(
  canvas: HTMLCanvasElement,
  data: WaveformCardData,
  palette: WaveformCardPalette,
): void {
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const sans = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';
  const mono = '"Space Mono", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle instrument grid in the background.
  ctx.save();
  ctx.strokeStyle = palette.line;
  ctx.globalAlpha = 0.32;
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= CARD_W; gx += 60) {
    ctx.beginPath();
    ctx.moveTo(gx + 0.5, 0);
    ctx.lineTo(gx + 0.5, CARD_H);
    ctx.stroke();
  }
  for (let gy = 0; gy <= CARD_H; gy += 60) {
    ctx.beginPath();
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(CARD_W, gy + 0.5);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 2;
  roundRectPath(ctx, 24.5, 24.5, CARD_W - 49, CARD_H - 49, 22);
  ctx.stroke();
  ctx.restore();

  const margin = 64;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = palette.accent;
  ctx.font = `700 20px ${mono}`;
  ctx.fillText("VOICE LAB / 목소리 변신 연구소", margin, 76);

  ctx.textAlign = "right";
  ctx.fillStyle = palette.muted;
  ctx.font = `500 17px ${sans}`;
  ctx.fillText("이 기기에서만 처리 · 서버 전송 없음", CARD_W - margin, 76);
  ctx.textAlign = "left";

  ctx.fillStyle = palette.ink;
  ctx.font = `800 58px ${sans}`;
  ctx.fillText(`${data.title} 변신 카드`, margin, 152);

  ctx.fillStyle = palette.muted;
  ctx.font = `500 20px ${mono}`;
  ctx.fillText(
    `원본 ${formatSeconds(data.originalDurationSec)}  →  변신 ${formatSeconds(data.resultDurationSec)}`,
    margin,
    190,
  );

  // Waveform panel
  const waveX = margin;
  const waveY = 224;
  const waveW = CARD_W - margin * 2;
  const waveH = 292;
  ctx.save();
  ctx.fillStyle = palette.panel;
  roundRectPath(ctx, waveX, waveY, waveW, waveH, 16);
  ctx.fill();
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  const laneH = (waveH - 24) / 2;
  drawLane(ctx, data.original, "원본", waveX + 10, waveY + 12, waveW - 20, laneH, palette.original, palette, 0.72);
  drawLane(ctx, data.result, "변신", waveX + 10, waveY + 12 + laneH, waveW - 20, laneH, palette.accent, palette, 0.95);

  // Explanation block
  const textY = 556;
  ctx.fillStyle = palette.accent;
  ctx.font = `700 19px ${mono}`;
  ctx.fillText("무엇을 바꿨나요?", margin, textY);
  ctx.fillStyle = palette.ink;
  ctx.font = `500 21px ${sans}`;
  let cursorY = textY + 38;
  const maxTextW = CARD_W - margin * 2 - 28;
  for (const line of data.explanation.slice(0, 3)) {
    const wrapped = wrapLines(ctx, line, maxTextW, 2);
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(margin + 7, cursorY - 7, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.ink;
    for (const part of wrapped) {
      ctx.fillText(part, margin + 26, cursorY);
      cursorY += 29;
    }
    cursorY += 5;
  }

  // Parameter chips
  const chipY = 786;
  const chipFont = `500 17px ${mono}`;
  ctx.font = chipFont;
  ctx.textBaseline = "middle";
  let cursorX = margin;
  let rowY = chipY;
  const maxChips = 8;
  const shown = data.chips.slice(0, maxChips);
  for (let i = 0; i < shown.length; i += 1) {
    const text = shown[i];
    const width = ctx.measureText(text).width + 26;
    if (cursorX + width > CARD_W - margin) {
      if (rowY > chipY) break;
      rowY += 40;
      cursorX = margin;
      if (cursorX + width > CARD_W - margin) break;
    }
    ctx.save();
    ctx.fillStyle = palette.panel;
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, cursorX, rowY - 16, width, 32, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = palette.muted;
    ctx.fillText(text, cursorX + 13, rowY + 1);
    ctx.restore();
    cursorX += width + 10;
  }
  ctx.textBaseline = "alphabetic";

  // Footer
  ctx.fillStyle = palette.muted;
  ctx.font = `500 15px ${mono}`;
  ctx.fillText(
    data.footer ?? "녹음과 변신은 브라우저 메모리에서만 · voice-lab",
    margin,
    CARD_H - 46,
  );
  ctx.textAlign = "right";
  ctx.fillText("REC → FX → WAV", CARD_W - margin, CARD_H - 46);
  ctx.textAlign = "left";
}

/** Render and return a PNG Blob for the card. */
export function renderWaveformCardPng(
  data: WaveformCardData,
  palette: WaveformCardPalette,
): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  drawWaveformCard(canvas, data, palette);
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    } catch {
      resolve(null);
    }
  });
}
