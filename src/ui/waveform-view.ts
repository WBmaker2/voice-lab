import { computePeaks } from "../domain/peaks";
import type { PresetId } from "../domain/types";

export type WaveLane = {
  buffer: AudioBuffer | null;
  label: string;
  /** Draw this lane in the preset/accent colour (defaults to lane index 1). */
  accent?: boolean;
  /** Keeps a lane's position when the buffer is temporarily missing. */
  emptyText?: string;
};

type Options = {
  reducedMotion?: () => boolean;
  emptyLaneText?: string;
};

type Palette = {
  original: string;
  accent: string;
  grid: string;
  text: string;
  muted: string;
  bg: string;
};

function readVar(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const value = style.getPropertyValue(name).trim();
  return value || fallback;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Canvas 2D waveform lanes. Draws min/max peaks for each lane, supports
 * high-DPI screens, resizes with its container, and can animate a short
 * left-to-right reveal unless reduced motion is requested.
 */
export class WaveformCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly options: Options;
  private lanes: WaveLane[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private raf = 0;
  private progress = 1;
  private cssWidth = 0;
  private cssHeight = 0;

  constructor(canvas: HTMLCanvasElement, options: Options = {}) {
    this.canvas = canvas;
    this.options = options;
    this.ctx = canvas.getContext("2d");
    if (!canvas.hasAttribute("role")) canvas.setAttribute("role", "img");
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.resizeAndDraw());
      this.resizeObserver.observe(canvas);
    }
    window.addEventListener("resize", this.handleWindowResize);
  }

  private readonly handleWindowResize = (): void => {
    this.resizeAndDraw();
  };

  setPresetAccent(id: PresetId | "custom" | "duo"): void {
    this.canvas.dataset.accent = id;
  }

  /** Replace lanes. Set `animate` true only for a fresh result. */
  setLanes(lanes: WaveLane[], animate = false): void {
    this.lanes = lanes;
    this.cancelAnimation();
    const reduced = this.options.reducedMotion?.() ?? false;
    if (!animate || reduced) {
      this.progress = 1;
      this.resizeAndDraw();
      return;
    }
    this.progress = 0;
    const start = performance.now();
    const duration = 480;
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / duration);
      this.progress = easeOutCubic(t);
      this.draw();
      if (t < 1) {
        this.raf = requestAnimationFrame(step);
      } else {
        this.progress = 1;
        this.raf = 0;
        this.draw();
      }
    };
    this.raf = requestAnimationFrame(step);
  }

  /** Force an immediate redraw (theme changes, reduced motion toggled). */
  redraw(): void {
    this.cancelAnimation();
    this.progress = 1;
    this.resizeAndDraw();
  }

  private cancelAnimation(): void {
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private resizeAndDraw(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(0, Math.round(rect.width));
    const height = Math.max(0, Math.round(rect.height));
    if (width === 0 || height === 0) return;
    const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
    const pixelW = Math.round(width * dpr);
    const pixelH = Math.round(height * dpr);
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
    }
    this.cssWidth = width;
    this.cssHeight = height;
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    this.draw();
  }

  private palette(): Palette {
    const style = getComputedStyle(this.canvas);
    return {
      original: readVar(style, "--wave-original", "#8da3ad"),
      accent: readVar(style, "--wave-accent", "#3cf2c6"),
      grid: readVar(style, "--wave-grid", "rgba(140, 180, 190, 0.18)"),
      text: readVar(style, "--wave-text", "#e9f4f1"),
      muted: readVar(style, "--wave-muted", "#9db3bc"),
      bg: readVar(style, "--wave-bg", "#081420"),
    };
  }

  private draw(): void {
    const ctx = this.ctx;
    const width = this.cssWidth;
    const height = this.cssHeight;
    if (!ctx || width <= 0 || height <= 0) return;

    const palette = this.palette();
    const lanes = this.lanes.length > 0 ? this.lanes : [{ buffer: null, label: "파형", emptyText: this.options.emptyLaneText }];
    const compact = width < 420;
    const padLeft = compact ? 12 : 18;
    const padRight = compact ? 12 : 18;
    const padTop = compact ? 10 : 14;
    const padBottom = 24;
    const gap = compact ? 14 : 20;
    const plotW = Math.max(10, width - padLeft - padRight);
    const lanesTotal = height - padTop - padBottom - gap * (lanes.length - 1);
    const laneH = Math.max(30, lanesTotal / lanes.length);

    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);

    lanes.forEach((lane, index) => {
      const top = padTop + index * (laneH + gap);
      const center = top + laneH / 2;
      const isResultLane = lane.accent ?? index === 1;
      const color = isResultLane ? palette.accent : palette.original;
      const labelColor = isResultLane ? palette.accent : palette.text;

      // Grid: frame, zero line and quarter lines.
      ctx.save();
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft + 0.5, center + 0.5);
      ctx.lineTo(padLeft + plotW, center + 0.5);
      for (let q = 0; q <= 4; q += 1) {
        const x = Math.round(padLeft + (plotW * q) / 4) + 0.5;
        ctx.moveTo(x, top + 2);
        ctx.lineTo(x, top + laneH - 2);
      }
      ctx.stroke();
      ctx.restore();

      // Lane label pill for non-color identification.
      ctx.save();
      ctx.font = `700 ${compact ? 11 : 12}px "Space Mono", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
      ctx.textBaseline = "top";
      const labelText = lane.label;
      const textW = ctx.measureText(labelText).width;
      const chipX = padLeft + 4;
      const chipY = top + 4;
      const chipH = compact ? 19 : 21;
      ctx.fillStyle = palette.bg;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(chipX, chipY, textW + 14, chipH);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(chipX + 0.5, chipY + 0.5, textW + 13, chipH - 1);
      ctx.fillStyle = labelColor;
      ctx.fillText(labelText, chipX + 7, chipY + (compact ? 4 : 4.5));
      ctx.restore();

      if (!lane.buffer || lane.buffer.length === 0) {
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = palette.grid;
        ctx.beginPath();
        ctx.moveTo(padLeft + plotW * 0.2, center + 0.5);
        ctx.lineTo(padLeft + plotW * 0.8, center + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = palette.muted;
        ctx.font = `500 ${compact ? 11 : 12}px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lane.emptyText ?? this.options.emptyLaneText ?? "아직 파형이 없어요", padLeft + plotW / 2, center + 2);
        ctx.restore();
        return;
      }

      const buffer = lane.buffer;
      const peaks = computePeaks(buffer, 220);
      const buckets = peaks.min.length;
      const innerTop = top + chipH + 8;
      const innerBottom = top + laneH;
      const innerCenter = (innerTop + innerBottom) / 2;
      const maxAmp = Math.max(6, (innerBottom - innerTop) / 2 - 3);
      const barStep = plotW / buckets;
      const barWidth = Math.max(1, barStep * 0.68);

      ctx.save();
      ctx.beginPath();
      ctx.rect(padLeft, innerTop, plotW * this.progress, innerBottom - innerTop);
      ctx.clip();
      ctx.fillStyle = color;
      ctx.globalAlpha = isResultLane ? 0.94 : 0.72;
      for (let i = 0; i < buckets; i += 1) {
        const x = padLeft + (i + 0.5) * barStep;
        const topY = innerCenter + peaks.min[i] * maxAmp;
        const bottomY = innerCenter + peaks.max[i] * maxAmp;
        const barH = Math.max(1.2, bottomY - topY);
        ctx.fillRect(x - barWidth / 2, topY, barWidth, barH);
      }
      ctx.restore();

      // Thin progress edge while animating.
      if (this.progress < 1) {
        const edgeX = Math.round(padLeft + plotW * this.progress) + 0.5;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(edgeX, innerTop);
        ctx.lineTo(edgeX, innerBottom);
        ctx.stroke();
        ctx.restore();
      }
    });

    // Time axis under the final lane (uses the longest visible buffer).
    const maxDuration = lanes.reduce((max, lane) => Math.max(max, lane.buffer?.duration ?? 0), 0);
    if (maxDuration > 0) {
      ctx.save();
      ctx.fillStyle = palette.muted;
      ctx.font = `500 ${compact ? 10 : 11}px "Space Mono", ui-monospace, monospace`;
      ctx.textBaseline = "bottom";
      const y = height - 5;
      const labels: Array<{ pos: number; align: CanvasTextAlign; text: string }> = [
        { pos: 0, align: "left", text: "0.0s" },
        { pos: 0.5, align: "center", text: `${(maxDuration / 2).toFixed(1)}s` },
        { pos: 1, align: "right", text: `${maxDuration.toFixed(1)}s` },
      ];
      for (const tick of labels) {
        ctx.textAlign = tick.align;
        ctx.fillText(tick.text, padLeft + plotW * tick.pos, y);
      }
      ctx.restore();
    }
  }

  destroy(): void {
    this.cancelAnimation();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener("resize", this.handleWindowResize);
  }
}
