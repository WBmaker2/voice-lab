import { tr } from "../i18n";
import { icon } from "../ui/icons";

let overlay: HTMLElement | null = null;
let installed = false;

/**
 * Accessible recovery panel for unexpected runtime errors. Nothing is sent
 * anywhere; the user can go back to the home screen or dismiss and continue.
 */
export function showFatalFallback(): void {
  if (typeof document === "undefined" || overlay) return;
  overlay = document.createElement("aside");
  overlay.className = "fatal-fallback";
  overlay.setAttribute("role", "alert");
  overlay.setAttribute("aria-live", "assertive");
  overlay.setAttribute("aria-label", tr("예상치 못한 문제 안내", "Unexpected problem notice"));
  overlay.innerHTML = `
    <div class="fatal-fallback__panel">
      <span class="fatal-fallback__icon">${icon("alert", 24)}</span>
      <div class="fatal-fallback__body">
        <strong>${tr("예상치 못한 문제가 생겼어요", "Something unexpected happened")}</strong>
        <p>${tr(
          "화면 일부가 멈췄어요. 홈으로 돌아가 다시 시도해 주세요. 메모리 속 목소리는 새로고침하면 사라지고, 어디에도 전송되지 않아요.",
          "Part of the screen stopped working. Go back home and try again. Clips in memory disappear on refresh and are never sent anywhere.",
        )}</p>
        <div class="fatal-fallback__actions">
          <button type="button" class="btn btn--primary btn--small" data-fatal-home>${tr("홈으로 돌아가기", "Back to home")}</button>
          <button type="button" class="btn btn--ghost btn--small" data-fatal-close>${tr("닫고 계속하기", "Dismiss and continue")}</button>
        </div>
      </div>
    </div>
  `;
  overlay.querySelector<HTMLButtonElement>("[data-fatal-home]")?.addEventListener("click", () => {
    window.location.hash = "#/home";
    window.location.reload();
  });
  overlay.querySelector<HTMLButtonElement>("[data-fatal-close]")?.addEventListener("click", () => {
    overlay?.remove();
    overlay = null;
  });
  document.body.append(overlay);
}

export function installGlobalErrorHandling(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (event) => {
    // Only runtime script errors, not resource loading failures.
    if (event instanceof ErrorEvent && event.error) showFatalFallback();
  });
  window.addEventListener("unhandledrejection", () => {
    showFatalFallback();
  });
}
