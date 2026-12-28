import qrcode from "qrcode-generator";

export type QrMatrix = {
  size: number;
  /** Row-major modules including no quiet zone. true = dark. */
  modules: Uint8Array;
};

export function makeQrMatrix(text: string, level: "L" | "M" | "Q" | "H" = "M"): QrMatrix | null {
  const value = String(text ?? "").trim();
  if (!value || value.length > 2000) return null;
  try {
    const qr = qrcode(0, level);
    qr.addData(value, "Byte");
    qr.make();
    const size = qr.getModuleCount();
    const modules = new Uint8Array(size * size);
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        modules[row * size + col] = qr.isDark(row, col) ? 1 : 0;
      }
    }
    return { size, modules };
  } catch {
    return null;
  }
}

export type DrawQrOptions = {
  dark?: string;
  light?: string;
  /** Quiet zone in modules. */
  margin?: number;
  /** Use this pixel size for both canvas dimensions (square). */
  pixelSize?: number;
};

/** Draw a QR code onto a canvas (print-friendly black-on-white by default). */
export function drawQrToCanvas(canvas: HTMLCanvasElement, text: string, options: DrawQrOptions = {}): boolean {
  const matrix = makeQrMatrix(text);
  if (!matrix) return false;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const margin = options.margin ?? 4;
  const pixelSize = options.pixelSize ?? 480;
  const total = matrix.size + margin * 2;
  const cell = Math.max(1, Math.floor(pixelSize / total));
  const drawn = cell * total;
  canvas.width = drawn;
  canvas.height = drawn;
  const offset = Math.floor((drawn - cell * matrix.size) / 2);
  ctx.fillStyle = options.light ?? "#ffffff";
  ctx.fillRect(0, 0, drawn, drawn);
  ctx.fillStyle = options.dark ?? "#07101c";
  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (matrix.modules[row * matrix.size + col]) {
        ctx.fillRect(offset + col * cell, offset + row * cell, cell, cell);
      }
    }
  }
  return true;
}
