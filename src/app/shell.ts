import { openSettingsDialog, openUpdatesDialog } from "../ui/dialogs";
import { brandMark, icon } from "../ui/icons";

const NAV_ITEMS: Array<{ route: string; label: string; icon: Parameters<typeof icon>[0] }> = [
  { route: "home", label: "연구소", icon: "wave" },
  { route: "lab", label: "실험실", icon: "flask" },
  { route: "quiz", label: "원리 퀴즈", icon: "lightbulb" },
  { route: "class", label: "수업 카드", icon: "book" },
  { route: "help", label: "소리 원리", icon: "help" },
];

export function initShell(): void {
  const header = document.getElementById("site-header");
  const footer = document.getElementById("site-footer");
  if (!header || !footer) return;

  header.className = "site-header";
  header.innerHTML = `
    <div class="shell-bar">
      <a class="brand" href="#/home" aria-label="목소리 변신 연구소 홈">
        ${brandMark(40)}
        <span class="brand__text">
          <span class="brand__en">VOICE LAB</span>
          <span class="brand__ko">목소리 변신 연구소</span>
        </span>
      </a>
      <nav class="site-nav" aria-label="주요 메뉴">
        ${NAV_ITEMS.map(
          (item) =>
            `<a class="site-nav__link" href="#/${item.route}" data-nav="${item.route}">${icon(item.icon, 17)}<span>${item.label}</span></a>`,
        ).join("")}
      </nav>
      <div class="shell-actions">
        <span class="local-chip">${icon("lock", 14)}<span>기기 안에서만</span></span>
        <button type="button" class="btn btn--ghost btn--small settings-trigger" id="open-settings" aria-label="설정 열기">
          ${icon("settings", 18)}<span>설정</span>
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
          <strong>목소리 변신 연구소</strong>
          <p>녹음과 변신은 이 브라우저 안에서만. 계정도, 서버 전송도 없어요.</p>
        </div>
      </div>
      <nav class="footer-links" aria-label="더 알아보기">
        <a href="#/duo">${icon("chat", 15)} 대화 장면</a>
        <a href="#/quiz">${icon("lightbulb", 15)} 원리 퀴즈</a>
        <a href="#/class">${icon("book", 15)} 수업 카드</a>
        <a href="#/help">${icon("help", 15)} 소리 원리</a>
        <button type="button" class="footer-link-btn" id="open-updates">${icon("sparkle", 15)} 업데이트 내역</button>
      </nav>
    </div>
    <div class="footer-safety">
      <span>${icon("shield", 15)} 타인의 목소리는 꼭 허락을 받고 녹음하세요.</span>
      <span>${icon("headphones", 15)} 큰 소리로 오래 듣지 말고, 학교 공용 기기에서는 사용 후 ‘새로 녹음’으로 메모리 클립을 지워 주세요.</span>
    </div>
    <div class="footer-bottom">
      <span>VOICE LAB · 44.1kHz MONO · 서버 전송 0건</span>
      <span>오디오는 저장되지 않아요 · 내려받은 파일만 남아요</span>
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
