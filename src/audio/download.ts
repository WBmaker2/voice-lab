import { encodeWav } from "./wav";

/**
 * Trigger a download for a Blob. The object URL is always revoked shortly
 * after the click so temporary data does not linger.
 */
export function downloadBlob(blob: Blob, filename: string, revokeDelayMs = 1500): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.className = "visually-hidden";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), revokeDelayMs);
}

export function downloadWav(buffer: AudioBuffer, filename: string): Blob {
  const blob = encodeWav(buffer);
  downloadBlob(blob, filename);
  return blob;
}
