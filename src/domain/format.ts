function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** `m:ss.d` — used for clip durations and waveform headers. */
export function formatDuration(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const tenths = Math.round(safe * 10);
  const minutes = Math.floor(tenths / 600);
  const restTenths = tenths - minutes * 600;
  const secs = Math.floor(restTenths / 10);
  const digit = restTenths % 10;
  return `${minutes}:${pad2(secs)}.${digit}`;
}

/** `m:ss` — timer style. */
export function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const total = Math.floor(safe);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${pad2(secs)}`;
}

/** `5.2초` / `5.2s` — spoken/aria friendly duration. */
export function formatSeconds(seconds: number, language: "ko" | "en" = "ko"): string {
  return `${(Number.isFinite(seconds) && seconds > 0 ? seconds : 0).toFixed(1)}${language === "en" ? "s" : "초"}`;
}

export function formatDecimalSeconds(seconds: number, digits = 1): string {
  return `${(Number.isFinite(seconds) && seconds > 0 ? seconds : 0).toFixed(digits)}초`;
}

/** Local timestamp for download filenames: YYYYMMDD_HHMM. */
export function formatFileStamp(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  const h = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  return `${y}${m}${d}_${h}${min}`;
}

export function buildWavFilename(kind: string, date: Date = new Date()): string {
  const safeKind = kind.replace(/[^a-z0-9_-]/gi, "") || "custom";
  return `voice-lab_${safeKind}_${formatFileStamp(date)}.wav`;
}

export function buildPngFilename(kind: string, date: Date = new Date()): string {
  const safeKind = kind.replace(/[^a-z0-9_-]/gi, "") || "custom";
  return `voice-lab_waveform_${safeKind}_${formatFileStamp(date)}.png`;
}

/**
 * Strip folder paths and control characters from a user-supplied filename
 * before it is shown with textContent. Never used to build filesystem paths.
 */
export function sanitizeFileName(name: string): string {
  const base = String(name ?? "")
    .replace(/^.*[\\/]/, "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const cleaned = base.replace(/^\.+/, "").trim();
  if (!cleaned) return "오디오";
  return cleaned.length > 80 ? cleaned.slice(0, 80) : cleaned;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

/** mm:ss without decimal, used for playback progress readouts. */
export function formatPlaybackTime(seconds: number): string {
  return formatClock(seconds);
}
