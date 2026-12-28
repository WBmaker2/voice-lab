import { getDecodeContext } from "../audio/decode-context";
import { prepareFileClip } from "../audio/decode";
import { sanitizeFileName } from "../domain/format";
import { confirmAction } from "../ui/dialogs";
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

const REPLACE_MESSAGE =
  "메모리에만 있던 목소리·변신 결과·대화 클립이 사라져요. 이미 내려받은 WAV 파일은 그대로 남아요.";

/**
 * Ask before discarding an existing clip, clear memory, and route to the
 * record screen with auto-start armed for the next click/user gesture.
 */
export async function startNewRecordingFlow(): Promise<boolean> {
  if (store.clip.original) {
    const ok = await confirmAction({
      title: "기존 목소리를 버리고 새로 녹음할까요?",
      message: REPLACE_MESSAGE,
      confirmLabel: "버리고 새로 녹음",
      cancelLabel: "취소",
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
        title: "기존 목소리를 버리고 이 파일로 바꿀까요?",
        message: REPLACE_MESSAGE,
        confirmLabel: "버리고 이 파일 불러오기",
        cancelLabel: "취소",
        tone: "danger",
      });
      if (!ok) return;
    }

    importing = true;
    try {
      const prepared = await prepareFileClip(getDecodeContext(), file, store.settings.maxRecordSec);
      store.installMainClip({
        buffer: prepared.buffer,
        source: "file",
        name: sanitizeFileName(file.name),
        warnings: prepared.warnings,
      });
      navigate("#/result");
      showToast("파일을 불러왔어요. 프리셋을 골라 변신해 보세요.", "success");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "파일을 불러오지 못했어요. 다른 오디오 파일로 다시 시도해 주세요.";
      showToast(message, "error", 6500);
    } finally {
      importing = false;
    }
  });
}
