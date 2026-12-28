import "./styles/main.css";
import { initGlobalFileImport } from "./app/actions";
import { NAVIGATE_EVENT } from "./app/events";
import { ROUTE_TITLES, currentHash, parseHash, type RouteName } from "./app/router";
import { initShell, setActiveNav } from "./app/shell";
import { store } from "./app/store";
import { player } from "./audio/player";
import { DEFAULT_EFFECT_PARAMS, cloneParams, decodeFx } from "./domain/params";
import { initDialogs } from "./ui/dialogs";
import { renderHome } from "./ui/home";
import { renderRecordView } from "./ui/record-view";
import { renderResultView } from "./ui/result-view";
import type { View } from "./ui/view";

const main = document.getElementById("main");
if (!main) throw new Error("main element is missing");

initShell();
initDialogs(store);
initGlobalFileImport();

let currentView: View | null = null;
let lastHandledHash: string | null = null;
let initialRender = true;
let lastSharedRaw: string | null = null;
let mountSequence = 0;

/** Core flows stay in the initial bundle; the other rooms load on demand. */
const lazyRenderers: Partial<Record<RouteName, () => Promise<() => View>>> = {
  lab: () => import("./ui/lab-view").then((module) => module.renderLabView),
  help: () => import("./ui/help").then((module) => module.renderHelpView),
  quiz: () => import("./ui/quiz-view").then((module) => module.renderQuizView),
  class: () => import("./ui/class-view").then((module) => module.renderClassView),
  duo: () => import("./ui/duo-view").then((module) => module.renderDuoView),
};

const staticRenderers: Partial<Record<RouteName, () => View>> = {
  home: renderHome,
  record: renderRecordView,
  result: renderResultView,
};

function applySharedCode(raw: string): void {
  const params = decodeFx(raw);
  if (params) {
    store.labDraft = cloneParams(params);
    store.rememberLabDraft();
    store.labBanner = {
      tone: "success",
      message: "공유된 효과 설정을 불러왔어요. 내 목소리를 준비해 ‘적용해서 듣기’를 눌러 보세요.",
    };
  } else {
    store.labDraft = cloneParams(DEFAULT_EFFECT_PARAMS);
    store.labBanner = {
      tone: "error",
      message: "공유 링크의 효과 코드를 읽지 못했어요. 기본 설정으로 시작해요.",
    };
  }
}

function presentView(route: RouteName, view: View): void {
  currentView = view;
  main!.replaceChildren(view.el);
  main!.removeAttribute("aria-busy");
  window.scrollTo(0, 0);
  if (!initialRender) main!.focus({ preventScroll: true });
  initialRender = false;
  setActiveNav(route);
  document.title = ROUTE_TITLES[route];
}

async function mountView(route: RouteName): Promise<void> {
  const sequence = ++mountSequence;
  if (currentView) {
    currentView.destroy();
    currentView = null;
  }
  player.stop();
  setActiveNav(route);
  document.title = ROUTE_TITLES[route];

  const staticRenderer = staticRenderers[route];
  if (staticRenderer) {
    presentView(route, staticRenderer());
    return;
  }

  const loader = lazyRenderers[route];
  if (!loader) return;
  // A short loading note is shown only for the few milliseconds a lazy chunk
  // needs on first visit. Offline visits are served from the service worker.
  main!.setAttribute("aria-busy", "true");
  main!.innerHTML = `<p class="route-loading" role="status">화면을 준비하고 있어요…</p>`;
  try {
    const renderer = await loader();
    if (sequence !== mountSequence) return;
    presentView(route, renderer());
  } catch {
    if (sequence !== mountSequence) return;
    main!.removeAttribute("aria-busy");
    main!.innerHTML = `<div class="empty-console" role="alert"><h1>화면을 불러오지 못했어요</h1><p>인터넷 연결을 확인한 뒤 다시 시도해 주세요. 이미 한 번 방문한 화면은 오프라인에서도 열려요.</p><p><a class="btn btn--primary" href="#/home">홈으로 돌아가기</a></p></div>`;
  }
}

function handleLocation(force = false): void {
  let raw = currentHash();
  if (!force && raw === lastHandledHash) return;

  const parsed = parseHash(raw);
  let route = parsed.route;

  if (parsed.unknown) {
    history.replaceState(null, "", "#/home");
    raw = "#/home";
    route = "home";
  }

  if (parsed.sharedCode) {
    if (lastSharedRaw !== raw) {
      applySharedCode(raw);
      lastSharedRaw = raw;
    }
  } else if (!raw.startsWith("#fx=")) {
    // Leaving a shared-code URL ends that session; pasting the same code later
    // should load the shared settings again.
    lastSharedRaw = null;
  }

  lastHandledHash = raw || "#/home";
  void mountView(route);
}

window.addEventListener(NAVIGATE_EVENT, () => handleLocation(true));
window.addEventListener("popstate", () => handleLocation(false));
window.addEventListener("hashchange", () => handleLocation(false));
window.addEventListener("pageshow", (event) => {
  if ((event as PageTransitionEvent).persisted) handleLocation(true);
});

// Unknown-route fallback: make sure subsequent navigation matches the URL.
if (parseHash(currentHash()).unknown) {
  history.replaceState(null, "", "#/home");
}

handleLocation(true);

// Service worker is generated only in production builds (vite.config.ts).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const swUrl = new URL("sw.js", document.baseURI).href;
    navigator.serviceWorker.register(swUrl).catch(() => {
      // Offline caching is an enhancement; the app works without it.
    });
  });
}
