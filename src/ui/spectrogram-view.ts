import { monoPcmFromBuffer, estimatePitchTrack, type PitchTrack } from "../domain/pitch";
import {
  compareBandEnergies,
  computeSpectrogramAsync,
  describeSpectrumComparison,
  samplesAsBuffer,
  type SpectrogramData,
  type SpectrogramOptions,
} from "../domain/spectrogram";
import type { EffectParams, Language } from "../domain/types";

export type SpectrogramRenderInput = {
  original: AudioBuffer;
  result: AudioBuffer | null;
  params: EffectParams | null;
  language: Language;
};

type StoredData = {
  original: SpectrogramData;
  result: SpectrogramData | null;
  pitchOriginal: PitchTrack | null;
  pitchResult: PitchTrack | null;
  summary: string;
  language: Language;
};

type WorkerResponse =
  | { id: number; ok: true; kind: "spectrogram"; data: SpectrogramData }
  | {
      id: number;
      ok: true;
      kind: "pitch";
      times: Float32Array;
      hz: Float32Array;
      medianHz: number;
      meanHz: number;
      voicedRatio: number;
    }
  | { id: number; ok: false; error: string };

type PendingRequest = {
  resolve: (value: WorkerResponse) => void;
  reject: (error: Error) => void;
};

let analysisWorker: Worker | null | undefined;
let analysisRequestId = 0;
const pendingAnalysis = new Map<number, PendingRequest>();

function getAnalysisWorker(): Worker | null {
  if (analysisWorker !== undefined) return analysisWorker;
  try {
    if (typeof Worker === "undefined") {
      analysisWorker = null;
      return null;
    }
    const worker = new Worker(new URL("../workers/analysis-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const pending = pendingAnalysis.get(response.id);
      if (!pending) return;
      pendingAnalysis.delete(response.id);
      if (response.ok) pending.resolve(response);
      else pending.reject(new Error(response.error));
    };
    worker.onerror = () => {
      for (const pending of pendingAnalysis.values()) pending.reject(new Error("analysis worker failed"));
      pendingAnalysis.clear();
      analysisWorker = null;
      try {
        worker.terminate();
      } catch {
        // ignore
      }
    };
    analysisWorker = worker;
  } catch {
    analysisWorker = null;
  }
  return analysisWorker;
}

function callWorker(request: Record<string, unknown>, transfer: Transferable[]): Promise<WorkerResponse> | null {
  const worker = getAnalysisWorker();
  if (!worker) return null;
  const id = ++analysisRequestId;
  return new Promise<WorkerResponse>((resolve, reject) => {
    pendingAnalysis.set(id, { resolve, reject });
    try {
      worker.postMessage({ ...request, id }, transfer);
    } catch (error) {
      pendingAnalysis.delete(id);
      reject(error instanceof Error ? error : new Error("postMessage failed"));
    }
  });
}

async function analyzeSpectrogram(
  samples: Float32Array,
  sampleRate: number,
  options: SpectrogramOptions,
): Promise<SpectrogramData> {
  const copy = samples.slice();
  const pending = callWorker({ kind: "spectrogram", samples: copy, sampleRate, options }, [copy.buffer]);
  if (pending) {
    try {
      const response = await pending;
      if (response.ok && response.kind === "spectrogram") return response.data;
    } catch {
      // fall through to main-thread analysis
    }
  }
  return computeSpectrogramAsync(samplesAsBuffer(samples, sampleRate), options, { batchSize: 12 });
}

async function analyzePitch(samples: Float32Array, sampleRate: number, frames = 48): Promise<PitchTrack> {
  const copy = samples.slice();
  const pending = callWorker({ kind: "pitch", samples: copy, sampleRate, frames }, [copy.buffer]);
  if (pending) {
    try {
      const response = await pending;
      if (response.ok && response.kind === "pitch") {
        return {
          times: response.times,
          hz: response.hz,
          medianHz: response.medianHz,
          meanHz: response.meanHz,
          voicedRatio: response.voicedRatio,
          sampleRate,
        };
      }
    } catch {
      // fall through
    }
  }
  return estimatePitchTrack(samples, sampleRate, { frames });
}

type RGB = [number, number, number];

function hexToRgb(hex: string, fallback: RGB): RGB {
  const raw = hex.trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return fallback;
  return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
}

function readStyleVar(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const value = style.getPropertyValue(name).trim();
  return value || fallback;
}

function interpolateStops(stops: RGB[], t: number): RGB {
  const clamped = Math.min(1, Math.max(0, t));
  const scaled = clamped * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - index;
  const a = stops[index];
  const b = stops[index + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * frac),
    Math.round(a[1] + (b[1] - a[1]) * frac),
    Math.round(a[2] + (b[2] - a[2]) * frac),
  ];
}

/**
 * Canvas renderer for paired frequency maps. Everything here (STFT, band
 * summary, drawing) lives in this lazy-loaded module so the initial bundle
 * never pays for it until a user opens the frequency view.
 */
export class SpectrogramView {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private resizeObserver: ResizeObserver | null = null;
  private data: StoredData | null = null;
  private token = 0;
  private cssWidth = 0;
  private cssHeight = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.resizeAndDraw());
      this.resizeObserver.observe(canvas);
    }
    window.addEventListener("resize", this.handleWindowResize);
  }

  private readonly handleWindowResize = (): void => {
    this.resizeAndDraw();
  };

  /** Compute both maps off the main task in batches, then draw. */
  async render(input: SpectrogramRenderInput): Promise<string> {
    const token = ++this.token;
    const width = this.canvas.getBoundingClientRect().width || 600;
    const columns = Math.max(80, Math.min(180, Math.round(width / 4)));
    const options = { columns, fftSize: 1024, maxFreq: 8000 };
    const originalSamples = monoPcmFromBuffer(input.original);
    const originalRate = input.original.sampleRate || 44100;
    const [original, pitchOriginal] = await Promise.all([
      analyzeSpectrogram(originalSamples, originalRate, options),
      analyzePitch(originalSamples, originalRate),
    ]);
    if (token !== this.token) return "";
    let result: SpectrogramData | null = null;
    let pitchResult: PitchTrack | null = null;
    let summary: string;
    if (input.result && input.params) {
      const resultSamples = monoPcmFromBuffer(input.result);
      const resultRate = input.result.sampleRate || 44100;
      const [resultData, resultPitch] = await Promise.all([
        analyzeSpectrogram(resultSamples, resultRate, options),
        analyzePitch(resultSamples, resultRate),
      ]);
      if (token !== this.token) return "";
      result = resultData;
      pitchResult = resultPitch;
      const bands = compareBandEnergies(original, result);
      summary = describeSpectrumComparison(input.params, bands, input.language, {
        originalHz: pitchOriginal.medianHz,
        resultHz: pitchResult.medianHz,
      });
    } else {
      summary =
        input.language === "en"
          ? "No transformed result yet. Pick a preset to compare two frequency maps side by side."
          : "아직 변신 결과가 없어요. 프리셋을 고르면 원본과 변신의 주파수 지도를 나란히 비교해요.";
    }
    if (token !== this.token) return "";
    this.data = { original, result, pitchOriginal, pitchResult, summary, language: input.language };
    this.resizeAndDraw();
    return summary;
  }

  redraw(): void {
    this.resizeAndDraw();
  }

  private resizeAndDraw(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (width <= 0 || height <= 0) return;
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

  private draw(): void {
    const ctx = this.ctx;
    const width = this.cssWidth;
    const height = this.cssHeight;
    if (!ctx || width <= 0 || height <= 0) return;
    const style = getComputedStyle(this.canvas);
    const isLight = document.documentElement.dataset.theme === "light";
    const bg = readStyleVar(style, "--spec-bg", isLight ? "#f3f8f8" : "#081421");
    const grid = readStyleVar(style, "--wave-grid", isLight ? "rgba(7,52,62,.16)" : "rgba(153,195,203,.2)");
    const muted = readStyleVar(style, "--wave-muted", isLight ? "#44616a" : "#9ab2b9");
    const accent = readStyleVar(style, "--wave-accent", "#3cf2c6");
    const stops: RGB[] = isLight
      ? [
          hexToRgb(readStyleVar(style, "--spec-0", "#f3f8f8"), [243, 248, 248]),
          hexToRgb(readStyleVar(style, "--spec-1", "#a7dedc"), [167, 222, 220]),
          hexToRgb(readStyleVar(style, "--spec-2", "#1a8d7e"), [26, 141, 126]),
          hexToRgb(readStyleVar(style, "--spec-3", "#8a4300"), [138, 67, 0]),
        ]
      : [
          hexToRgb(readStyleVar(style, "--spec-0", "#09162b"), [9, 22, 43]),
          hexToRgb(readStyleVar(style, "--spec-1", "#145a80"), [20, 90, 128]),
          hexToRgb(readStyleVar(style, "--spec-2", "#2fd6c2"), [47, 214, 194]),
          hexToRgb(readStyleVar(style, "--spec-3", "#ffe37a"), [255, 227, 122]),
        ];

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const data = this.data;
    const language: Language = data?.language ?? "ko";
    const compact = width < 460;
    const padLeft = compact ? 38 : 48;
    const padRight = compact ? 30 : 36;
    const padTop = compact ? 8 : 12;
    const padBottom = 8;
    const gap = compact ? 14 : 18;
    const plotW = Math.max(20, width - padLeft - padRight);
    const laneH = Math.max(60, (height - padTop - padBottom - gap) / 2);

    const lanes: Array<{
      data: SpectrogramData | null;
      label: string;
      color: string;
      original: SpectrogramData | null;
    }> = [
      {
        data: data?.original ?? null,
        label: data?.language === "en" ? "Original" : "원본",
        color: readStyleVar(style, "--wave-original", isLight ? "#5c747d" : "#8ba5b0"),
        original: data?.original ?? null,
      },
      {
        data: data?.result ?? null,
        label: data?.language === "en" ? "Transformed" : "변신",
        color: accent,
        original: data?.original ?? null,
      },
    ];

    lanes.forEach((lane, index) => {
      const top = padTop + index * (laneH + gap);
      const imgTop = top + 4;
      const imgH = laneH - 22;
      const imgBottom = imgTop + imgH;

      // Frame + grid
      ctx.save();
      ctx.strokeStyle = grid;
      ctx.lineWidth = 1;
      ctx.strokeRect(padLeft + 0.5, imgTop + 0.5, plotW - 1, Math.max(1, imgH - 1));
      for (let q = 1; q <= 3; q += 1) {
        const gx = Math.round(padLeft + (plotW * q) / 4) + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, imgTop);
        ctx.lineTo(gx, imgTop + imgH);
        ctx.stroke();
      }
      ctx.restore();

      // Label chip
      ctx.save();
      ctx.font = `700 ${compact ? 11 : 12}px "Space Mono", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
      ctx.textBaseline = "top";
      const labelW = ctx.measureText(lane.label).width;
      const chipX = padLeft + 4;
      const chipY = imgTop + 4;
      ctx.fillStyle = bg;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(chipX, chipY, labelW + 14, compact ? 19 : 21);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = lane.color;
      ctx.strokeRect(chipX + 0.5, chipY + 0.5, labelW + 13, compact ? 18 : 20);
      ctx.fillStyle = lane.color;
      ctx.fillText(lane.label, chipX + 7, chipY + 4);
      ctx.restore();

      if (!lane.data) {
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = grid;
        ctx.beginPath();
        ctx.moveTo(padLeft + plotW * 0.2, imgTop + imgH / 2 + 0.5);
        ctx.lineTo(padLeft + plotW * 0.8, imgTop + imgH / 2 + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = muted;
        ctx.font = `500 ${compact ? 11 : 12}px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          language === "en" ? "Pick a preset to compare" : "프리셋을 고르면 여기에 나타나요",
          padLeft + plotW / 2,
          imgTop + imgH / 2 + 2,
        );
        ctx.restore();
      } else {
        // Build column-major ImageData, flipping so low frequencies sit at the bottom.
        const { columns, rows, values } = lane.data;
        const imageCanvas = document.createElement("canvas");
        imageCanvas.width = columns;
        imageCanvas.height = rows;
        const imageCtx = imageCanvas.getContext("2d");
        if (imageCtx) {
          const image = imageCtx.createImageData(columns, rows);
          const pixels = image.data;
          for (let col = 0; col < columns; col += 1) {
            for (let row = 0; row < rows; row += 1) {
              const value = values[col * rows + row] ?? 0;
              const [r, g, b] = interpolateStops(stops, value);
              const y = rows - 1 - row;
              const offset = (y * columns + col) * 4;
              pixels[offset] = r;
              pixels[offset + 1] = g;
              pixels[offset + 2] = b;
              pixels[offset + 3] = 255;
            }
          }
          imageCtx.putImageData(image, 0, 0);
          ctx.save();
          ctx.beginPath();
          ctx.rect(padLeft, imgTop, plotW, imgH);
          ctx.clip();
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(imageCanvas, 0, 0, columns, rows, padLeft, imgTop, plotW, imgH);
          ctx.restore();
        }
      }

      // F0 pitch track overlay (log scale on the right axis: 70Hz..1000Hz)
      const pitch = index === 0 ? data?.pitchOriginal ?? null : data?.pitchResult ?? null;
      const totalDur = lane.data ? Math.max(0.01, lane.data.durationSec) : 1;
      if (pitch && pitch.hz.length > 0) {
        const f0Min = 70;
        const f0Max = 1000;
        ctx.save();
        ctx.beginPath();
        ctx.rect(padLeft, imgTop, plotW, imgH);
        ctx.clip();
        ctx.strokeStyle = lane.color;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.lineJoin = "round";
        let drawing = false;
        ctx.beginPath();
        for (let i = 0; i < pitch.hz.length; i += 1) {
          const value = pitch.hz[i];
          if (value <= 0) {
            drawing = false;
            continue;
          }
          const x = padLeft + Math.min(1, Math.max(0, pitch.times[i] / totalDur)) * plotW;
          const logPos = Math.log(Math.min(f0Max, Math.max(f0Min, value)) / f0Min) / Math.log(f0Max / f0Min);
          const y = imgBottom - logPos * imgH;
          if (!drawing) {
            ctx.moveTo(x, y);
            drawing = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
        ctx.restore();
      }

      // Frequency axis labels on the left
      ctx.save();
      ctx.fillStyle = muted;
      ctx.font = `500 ${compact ? 8.5 : 9.5}px "Space Mono", ui-monospace, monospace`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const maxFreq = 8000;
      for (const freq of [0, 2000, 4000, 6000, 8000]) {
        const ratio = freq / maxFreq;
        const y = imgBottom - ratio * imgH;
        ctx.fillText(freq === 0 ? "0" : `${freq / 1000}k`, padLeft - 5, Math.min(imgBottom - 1, Math.max(imgTop + 1, y)));
      }
      ctx.restore();

      // Secondary right axis for pitch (log scale)
      if (pitch) {
        ctx.save();
        ctx.fillStyle = lane.color;
        ctx.font = `500 ${compact ? 8 : 8.5}px "Space Mono", ui-monospace, monospace`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        for (const freq of [100, 300, 1000]) {
          const logPos = Math.log(freq / 70) / Math.log(1000 / 70);
          const y = Math.min(imgBottom - 1, Math.max(imgTop + 1, imgBottom - logPos * imgH));
          ctx.fillText(freq === 1000 ? "1k" : String(freq), padLeft + plotW + 5, y);
        }
        ctx.restore();
      }

      // Time labels under the lane
      ctx.save();
      ctx.fillStyle = muted;
      ctx.font = `500 ${compact ? 9 : 10}px "Space Mono", ui-monospace, monospace`;
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillText("0.0s", padLeft, imgTop + imgH + 5);
      ctx.textAlign = "right";
      ctx.fillText(`${(lane.original?.durationSec ?? 0).toFixed(1)}s`, padLeft + plotW, imgTop + imgH + 5);
      ctx.restore();
    });
  }

  destroy(): void {
    this.token += 1;
    this.resizeObserver?.disconnect();
    window.removeEventListener("resize", this.handleWindowResize);
  }
}

export function spectrogramAriaLabel(summary: string, hasResult: boolean, language: Language): string {
  if (language === "en") {
    return `Frequency map from 0 to 8kHz. Original${hasResult ? " and transformed voice" : ", no result yet"}. ${summary}`;
  }
  return `0~8kHz 주파수 지도. 원본${hasResult ? "과 변신 목소리" : ", 아직 변신 결과 없음"}. ${summary}`;
}
