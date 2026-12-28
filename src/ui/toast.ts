import { icon } from "./icons";

export type ToastTone = "info" | "success" | "error";

function toastRegion(): HTMLElement | null {
  return document.getElementById("toast-region");
}

export function showToast(message: string, tone: ToastTone = "info", durationMs = 4600): void {
  const region = toastRegion();
  if (!region) return;

  const toast = document.createElement("div");
  toast.className = `toast toast--${tone}`;
  toast.setAttribute("role", tone === "error" ? "alert" : "status");

  const iconWrap = document.createElement("span");
  iconWrap.className = "toast__icon";
  iconWrap.innerHTML = icon(tone === "error" ? "alert" : tone === "success" ? "check" : "info", 18);

  const text = document.createElement("span");
  text.className = "toast__text";
  text.textContent = message;

  const close = document.createElement("button");
  close.type = "button";
  close.className = "toast__close";
  close.setAttribute("aria-label", "알림 닫기");
  close.innerHTML = icon("close", 16);
  close.addEventListener("click", () => toast.remove());

  toast.append(iconWrap, text, close);
  region.append(toast);

  while (region.children.length > 3) region.firstElementChild?.remove();

  window.setTimeout(() => {
    toast.classList.add("toast--leaving");
    window.setTimeout(() => toast.remove(), 220);
  }, durationMs);
}
