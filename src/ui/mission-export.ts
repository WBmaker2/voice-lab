import type { Language } from "../domain/types";
import type { WaveformCardPalette } from "./waveform-export";

export type MissionWaveformLane = {
  peaks: { min: Float32Array; max: Float32Array };
  label: string;
  durationLabel: string;
};

export type MissionNoteCardData = {
  language: Language;
  missionTitle: string;
  missionGoal: string;
  steps: string[];
  question: string;
  observed: string;
  numbers: string;
  learned: string;
  prediction?: string;
  selfAssessment?: string;
  waveforms?: { original: MissionWaveformLane; result: MissionWaveformLane | null } | null;
};

const CARD_W = 1200;
const CARD_H = 1080;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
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

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const paragraphs = text.split(/\n+/);
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      const attempt = current ? `${current} ${word}` : word;
      if (ctx.measureText(attempt).width <= maxWidth) {
        current = attempt;
      } else {
        if (current) lines.push(current);
        current = "";
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
        } else {
          let chunk = "";
          for (const char of Array.from(word)) {
            if (ctx.measureText(chunk + char).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = "";
            }
            chunk += char;
          }
          current = chunk;
        }
      }
      if (lines.length >= maxLines) break;
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (lines.length >= maxLines) break;
  }
  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    let last = trimmed[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    trimmed[maxLines - 1] = `${last}…`;
    return trimmed;
  }
  return lines.length > 0 ? lines : ["—"];
}

function drawWaveLane(
  ctx: CanvasRenderingContext2D,
  lane: MissionWaveformLane | null,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  muted: string,
  mono: string,
  sans: string,
  emptyText: string,
): void {
  const labelW = 190;
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `700 16px ${mono}`;
  ctx.textBaseline = "middle";
  ctx.fillText(lane ? lane.label : "—", x + 12, y + h / 2 - 8, labelW - 16);
  ctx.fillStyle = muted;
  ctx.font = `500 13px ${mono}`;
  ctx.fillText(lane ? lane.durationLabel : emptyText, x + 12, y + h / 2 + 10, labelW - 16);

  const plotX = x + labelW;
  const plotW = w - labelW - 16;
  const mid = y + h / 2;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(plotX, mid + 0.5);
  ctx.lineTo(plotX + plotW, mid + 0.5);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (lane) {
    const count = lane.peaks.min.length;
    if (count > 0) {
      const step = plotW / count;
      const barW = Math.max(1.2, step * 0.72);
      const scale = h / 2 - 4;
      ctx.fillStyle = color;
      for (let i = 0; i < count; i += 1) {
        const top = mid + lane.peaks.min[i] * scale;
        const bottom = mid + lane.peaks.max[i] * scale;
        const barH = Math.max(1.2, bottom - top);
        ctx.fillRect(plotX + i * step, top, barW, barH);
      }
    }
  } else {
    ctx.fillStyle = muted;
    ctx.font = `500 15px ${sans}`;
    ctx.textBaseline = "middle";
    ctx.fillText(emptyText, plotX + 8, mid);
  }
  ctx.restore();
}

export function drawMissionNoteCard(
  canvas: HTMLCanvasElement,
  data: MissionNoteCardData,
  palette: WaveformCardPalette,
): void {
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const sans = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';
  const mono = '"Space Mono", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  const en = data.language === "en";

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.save();
  ctx.strokeStyle = palette.line;
  ctx.globalAlpha = 0.3;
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
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 2;
  roundRect(ctx, 24.5, 24.5, CARD_W - 49, CARD_H - 49, 22);
  ctx.stroke();

  const margin = 64;
  const textW = CARD_W - margin * 2;
  ctx.fillStyle = palette.accent;
  ctx.font = `700 20px ${mono}`;
  ctx.fillText(en ? "VOICE LAB / INQUIRY NOTE" : "VOICE LAB / 탐구 노트", margin, 70);
  ctx.textAlign = "right";
  ctx.fillStyle = palette.muted;
  ctx.font = `500 16px ${sans}`;
  ctx.fillText(en ? "Stays in memory only · no server upload" : "메모리에만 있음 · 서버 전송 없음", CARD_W - margin, 70);
  ctx.textAlign = "left";

  ctx.fillStyle = palette.ink;
  ctx.font = `800 40px ${sans}`;
  ctx.fillText(en ? "Sound Inquiry Note" : "소리 탐구 노트", margin, 124);
  ctx.fillStyle = palette.accent;
  ctx.font = `700 26px ${sans}`;
  ctx.fillText(wrap(ctx, data.missionTitle, textW, 1)[0], margin, 166);
  ctx.fillStyle = palette.muted;
  ctx.font = `500 19px ${sans}`;
  const goalLines = wrap(ctx, data.missionGoal, textW, 2);
  let y = 200;
  for (const line of goalLines) {
    ctx.fillText(line, margin, y);
    y += 26;
  }

  // Optional mini waveform comparison (original vs transformed).
  y += 8;
  if (data.waveforms) {
    const boxH = 126;
    ctx.fillStyle = palette.panel;
    roundRect(ctx, margin, y, textW, boxH, 12);
    ctx.fill();
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = palette.line;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(margin + 12, y + boxH / 2);
    ctx.lineTo(margin + textW - 12, y + boxH / 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    drawWaveLane(
      ctx,
      data.waveforms.original,
      margin,
      y,
      textW,
      boxH / 2,
      palette.original,
      palette.muted,
      mono,
      sans,
      en ? "No clip" : "목소리 없음",
    );
    drawWaveLane(
      ctx,
      data.waveforms.result,
      margin,
      y + boxH / 2,
      textW,
      boxH / 2,
      palette.accent,
      palette.muted,
      mono,
      sans,
      en ? "Not transformed yet" : "아직 변신 전",
    );
    y += boxH + 16;
  }

  // Steps
  ctx.fillStyle = palette.ink;
  ctx.font = `700 19px ${sans}`;
  ctx.fillText(en ? "Steps" : "실험 순서", margin, y + 8);
  y += 30;
  for (let index = 0; index < Math.min(4, data.steps.length); index += 1) {
    const step = data.steps[index];
    ctx.fillStyle = palette.accent;
    ctx.font = `700 17px ${mono}`;
    ctx.fillText(`${index + 1}.`, margin, y);
    ctx.fillStyle = palette.ink;
    ctx.font = `500 17px ${sans}`;
    const lines = wrap(ctx, step, textW - 32, 2);
    lines.forEach((line, lineIndex) => {
      ctx.fillText(line, margin + 32, y + lineIndex * 23);
    });
    y += lines.length * 23 + 4;
  }

  // Focus question
  y += 8;
  ctx.fillStyle = palette.panel;
  roundRect(ctx, margin, y - 18, textW, 42, 10);
  ctx.fill();
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = palette.accent;
  ctx.font = `700 16px ${sans}`;
  ctx.fillText(en ? "Focus question" : "관찰 질문", margin + 14, y + 8);
  ctx.fillStyle = palette.ink;
  ctx.font = `500 17px ${sans}`;
  ctx.fillText(wrap(ctx, data.question, textW - 160, 1)[0], margin + 150, y + 8);
  y += 42;

  // Observation fields
  const fields: Array<{ label: string; value: string }> = en
    ? [
        { label: "What I observed", value: data.observed },
        { label: "Numbers to compare", value: data.numbers },
        { label: "What I learned", value: data.learned },
      ]
    : [
        { label: "관찰한 것", value: data.observed },
        { label: "숫자로 비교", value: data.numbers },
        { label: "새로 알게 된 점", value: data.learned },
      ];
  y += 6;
  fields.forEach((field) => {
    ctx.fillStyle = palette.accent;
    ctx.font = `700 16px ${mono}`;
    ctx.fillText(field.label, margin, y + 10);
    y += 26;
    ctx.fillStyle = palette.ink;
    ctx.font = `500 19px ${sans}`;
    const lines = wrap(ctx, field.value.trim() || (en ? "(write your observation)" : "(관찰한 내용을 적어 보세요)"), textW, 2);
    for (const line of lines) {
      ctx.fillText(line, margin, y);
      y += 25;
    }
    y += 8;
  });

  if (data.prediction) {
    ctx.fillStyle = palette.muted;
    ctx.font = `500 15px ${sans}`;
    ctx.fillText(wrap(ctx, data.prediction, textW, 2)[0] ?? "", margin, y + 2);
    y += 22;
  }
  if (data.selfAssessment) {
    ctx.fillStyle = palette.muted;
    ctx.font = `500 15px ${sans}`;
    ctx.fillText(wrap(ctx, data.selfAssessment, textW, 1)[0] ?? "", margin, y + 2);
  }

  ctx.fillStyle = palette.muted;
  ctx.font = `500 15px ${mono}`;
  ctx.fillText(en ? "Record → transform → look → explain" : "녹음 → 변신 → 관찰 → 설명", margin, CARD_H - 46);
  ctx.textAlign = "right";
  ctx.fillText("voice-lab", CARD_W - margin, CARD_H - 46);
  ctx.textAlign = "left";
}

export function renderMissionNotePng(
  data: MissionNoteCardData,
  palette: WaveformCardPalette,
): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  drawMissionNoteCard(canvas, data, palette);
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    } catch {
      resolve(null);
    }
  });
}
