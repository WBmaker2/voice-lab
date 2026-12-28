import { tr } from "../i18n";
import { openSettingsDialog, openUpdatesDialog } from "../ui/dialogs";
import { brandMark, icon, type IconName } from "../ui/icons";

const NAV_ITEMS: Array<{ route: string; ko: string; en: string; icon: IconName }> = [
  { route: "home", ko: "연구소", en: "Lab", icon: "wave" },
  { route: "lab", ko: "실험실", en: "Workbench", icon: "flask" },
  { route: "quiz", ko: "원리 퀴즈", en: "Quiz", icon: "lightbulb" },
  { route: "class", ko: "수업 카드", en: "Lesson card", icon: "book" },
  { route: "help", ko: "소리 원리", en: "Sound guide", icon: "help" },
];

export function initShell(): void {
  const header = document.getElementById("site-header");
  const footer = document.getElementById("site-footer");
  if (!header || !footer) return;

  header.className = "site-header";
  header.innerHTML = `
    <div class="shell-bar">
      <a class="brand" href="#/home">
        ${brandMark(40)}
        <span class="brand__text">
          <span class="brand__en">VOICE LAB</span>
          <span class="brand__ko">${tr("목소리 변신 연구소", "Voice Lab")}</span>
        </span>
      </a>
      <nav class="site-nav" aria-label="${tr("주요 메뉴", "Main menu")}">
        ${NAV_ITEMS.map(
          (item) =>
            `<a class="site-nav__link" href="#/${item.route}" data-nav="${item.route}">${icon(item.icon, 17)}<span>${tr(item.ko, item.en)}</span></a>`,
        ).join("")}
      </nav>
      <div class="shell-actions">
        <span class="local-chip">${icon("lock", 14)}<span>${tr("기기 안에서만", "On this device only")}</span></span>
        <button type="button" class="btn btn--ghost btn--small settings-trigger" id="open-settings" aria-label="${tr("설정 열기", "Open settings")}">
          ${icon("settings", 18)}<span>${tr("설정", "Settings")}</span>
        </button>
      </div>
    </div>
  `;

  footer.className = "site-footer";
  footer.innerHTML = `
    <div class="footer-main">
      <div class="footer-brand">
        ${brandMark(34)}
        <div>
          <strong>${tr("목소리 변신 연구소", "Voice Lab")}</strong>
          <p>${tr(
            "녹음과 변신은 이 브라우저 안에서만. 계정도, 서버 전송도 없어요.",
            "Recording and effects stay inside this browser. No accounts, no uploads.",
          )}</p>
        </div>
      </div>
      <nav class="footer-links" aria-label="${tr("더 알아보기", "Explore more")}">
        <a href="#/duo">${icon("chat", 15)} ${tr("대화 장면", "Dialogue")}</a>
        <a href="#/story">${icon("book", 15)} ${tr("스토리 보드", "Story board")}</a>
        <a href="#/missions">${icon("pin", 15)} ${tr("탐구 미션", "Missions")}</a>
        <a href="#/quiz">${icon("lightbulb", 15)} ${tr("원리 퀴즈", "Quiz")}</a>
        <a href="#/class">${icon("book", 15)} ${tr("수업 카드", "Lesson card")}</a>
        <a href="#/classroom">${icon("clock", 15)} ${tr("수업 모드", "Class mode")}</a>
        <a href="#/help">${icon("help", 15)} ${tr("소리 원리", "Sound guide")}</a>
        <button type="button" class="footer-link-btn" id="open-updates">${icon("sparkle", 15)} ${tr("업데이트 내역", "Updates")}</button>
        <a href="https://github.com/WBmaker2/voice-lab/issues" target="_blank" rel="noopener noreferrer">${icon("chat", 15)} ${tr("의견 남기기", "Feedback")}</a>
      </nav>
    </div>
    <div class="footer-safety">
      <span>${icon("shield", 15)} ${tr("타인의 목소리는 꼭 허락을 받고 녹음하세요.", "Always get permission before recording someone else's voice.")}</span>
      <span>${icon("headphones", 15)} ${tr(
        "큰 소리로 오래 듣지 말고, 학교 공용 기기에서는 사용 후 ‘새로 녹음’으로 메모리 클립을 지워 주세요.",
        "Do not listen loudly for long. On shared devices, clear memory clips with New recording.",
      )}</span>
    </div>
    <div class="footer-bottom">
      <span>VOICE LAB · 44.1kHz MONO · ${tr("서버 전송 0건", "ZERO UPLOADS")}</span>
      <span>${tr("오디오는 저장되지 않아요 · 내려받은 파일만 남아요", "Audio is never stored · only downloaded files remain")}</span>
    </div>
  `;

  header.querySelector<HTMLButtonElement>("#open-settings")?.addEventListener("click", openSettingsDialog);
  footer.querySelector<HTMLButtonElement>("#open-updates")?.addEventListener("click", openUpdatesDialog);
}

export function setActiveNav(route: string): void {
  document.querySelectorAll<HTMLAnchorElement>(".site-nav__link").forEach((link) => {
    if (link.dataset.nav === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}
