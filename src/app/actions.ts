import { getDecodeContext } from "../audio/decode-context";
import { FileNeedsRangeError, prepareFileClip, prepareLongFileClip, probeAudioDuration } from "../audio/decode";
import { sanitizeFileName } from "../domain/format";
import { getLanguage, tr } from "../i18n";
import { confirmAction, pickLongFileRange } from "../ui/dialogs";
import { showToast } from "../ui/toast";
import { navigate } from "./router";
import { store } from "./store";

/* ------------------------------------------------------------------ */
/* beforeunload guard — active only while a recorder is running        */
/* ------------------------------------------------------------------ */

const unloadTokens = new Set<symbol>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (event) => {
    if (unloadTokens.size === 0) return;
    event.preventDefault();
    // Required by Chromium for the confirmation prompt.
    event.returnValue = "";
  });
}

/** Register beforeunload protection; call the returned function when recording ends. */
export function acquireUnloadGuard(): () => void {
  const token = Symbol("recording");
  unloadTokens.add(token);
  return () => {
    unloadTokens.delete(token);
  };
}

/* ------------------------------------------------------------------ */
/* Shared flows                                                        */
/* ------------------------------------------------------------------ */

function replaceMessage(): string {
  return tr(
    "메모리에만 있던 목소리·변신 결과·대화 클립이 사라져요. 이미 내려받은 WAV 파일은 그대로 남아요.",
    "The voice, results and dialogue clips in memory will disappear. WAV files you already downloaded stay on your device.",
  );
}

function englishFileError(error: unknown): string | null {
  const code = error && typeof error === "object" && "code" in error ? String((error as { code: unknown }).code) : "";
  switch (code) {
    case "decode":
      return "This file format cannot be read in the browser. Try MP3 or WAV.";
    case "too-short":
      return "The audio is too short. Please choose audio at least one second long.";
    case "too-large":
      return "The file is too large. Choose an audio file under 20MB.";
    case "too-long":
      return "Files longer than 15 minutes cannot be loaded at once. Please split them into shorter parts.";
    case "empty":
      return "The file is empty. Please choose another audio file.";
    default:
      return null;
  }
}

/**
 * Ask before discarding an existing clip, clear memory, and route to the
 * record screen with auto-start armed for the next click/user gesture.
 */
export async function startNewRecordingFlow(): Promise<boolean> {
  if (store.clip.original) {
    const ok = await confirmAction({
      title: tr("기존 목소리를 버리고 새로 녹음할까요?", "Discard the existing voice and record a new one?"),
      message: replaceMessage(),
      confirmLabel: tr("버리고 새로 녹음", "Discard and record"),
      cancelLabel: tr("취소", "Cancel"),
      tone: "danger",
    });
    if (!ok) return false;
    store.resetClip();
  }
  store.ui.autoStartRecord = true;
  navigate("#/record");
  return true;
}

/** Open the hidden global audio file input. Must be called directly from a click. */
export function requestMainFileImport(): void {
  const input = document.getElementById("global-file-input") as HTMLInputElement | null;
  if (!input) return;
  input.value = "";
  input.click();
}

export function initGlobalFileImport(): void {
  const input = document.getElementById("global-file-input") as HTMLInputElement | null;
  if (!input) return;
  let importing = false;

  input.addEventListener("change", async () => {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file || importing) return;

    if (store.clip.original) {
      const ok = await confirmAction({
        title: tr("기존 목소리를 버리고 이 파일로 바꿀까요?", "Discard the existing voice and use this file?"),
        message: replaceMessage(),
        confirmLabel: tr("버리고 이 파일 불러오기", "Discard and load this file"),
        cancelLabel: tr("취소", "Cancel"),
        tone: "danger",
      });
      if (!ok) return;
    }

    importing = true;
    try {
      const maxSec = store.settings.maxRecordSec;
      let prepared: Awaited<ReturnType<typeof prepareFileClip>>;
      try {
        prepared = await prepareFileClip(getDecodeContext(), file, maxSec);
      } catch (error) {
        if (error instanceof FileNeedsRangeError || (error as { code?: string } | null)?.code === "needs-range") {
          const durationSec =
            error instanceof FileNeedsRangeError ? error.durationSec : (await probeAudioDuration(file)) ?? 300;
          const startSec = await pickLongFileRange(durationSec, maxSec);
          if (startSec === null) return;
          prepared = await prepareLongFileClip(file, maxSec, startSec, durationSec);
        } else {
          throw error;
        }
      }
      store.installMainClip({
        buffer: prepared.buffer,
        source: "file",
        name: sanitizeFileName(file.name),
        warnings: prepared.warnings,
      });
      navigate("#/result");
      showToast(tr("파일을 불러왔어요. 프리셋을 골라 변신해 보세요.", "File loaded. Pick a preset to transform it."), "success");
    } catch (error) {
      const english = getLanguage() === "en" ? englishFileError(error) : null;
      const message = english
        ? english
        : error instanceof Error
          ? error.message
          : tr("파일을 불러오지 못했어요. 다른 오디오 파일로 다시 시도해 주세요.", "Could not load the file. Please try another audio file.");
      showToast(message, "error", 6500);
    } finally {
      importing = false;
    }
  });
}
