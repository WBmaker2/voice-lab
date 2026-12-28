import "./styles/main.css";
import { initGlobalFileImport } from "./app/actions";
import { installGlobalErrorHandling, showFatalFallback } from "./app/errors";
import { NAVIGATE_EVENT, SETTINGS_CHANGED_EVENT } from "./app/events";
import { currentHash, parseHash, routeTitle, type RouteName } from "./app/router";
import { initShell, setActiveNav } from "./app/shell";
import { store } from "./app/store";
import { player } from "./audio/player";
import { DEFAULT_EFFECT_PARAMS, cloneParams, decodeFx } from "./domain/params";
import { tr } from "./i18n";
import { initDialogs } from "./ui/dialogs";
import { renderHome } from "./ui/home";
import type { View } from "./ui/view";

const main = document.getElementById("main");
if (!main) throw new Error("main element is missing");

installGlobalErrorHandling();
initShell();
initDialogs(store);
initGlobalFileImport();

let currentView: View | null = null;
let lastHandledHash: string | null = null;
let initialRender = true;
let lastSharedRaw: string | null = null;
let mountSequence = 0;

/**
 * Only the landing screen is in the initial bundle. Recording, the result
 * workbench (waveform/spectrogram/trim/pins) and all other rooms load on
 * demand, keeping the first transfer under the 80KB gzip budget while the
 * service worker precaches every chunk for offline use after the first visit.
 */
const lazyRenderers: Partial<Record<RouteName, () => Promise<() => View>>> = {
  record: () => import("./ui/record-view").then((module) => module.renderRecordView),
  result: () => import("./ui/result-view").then((module) => module.renderResultView),
  lab: () => import("./ui/lab-view").then((module) => module.renderLabView),
  help: () => import("./ui/help").then((module) => module.renderHelpView),
  quiz: () => import("./ui/quiz-view").then((module) => module.renderQuizView),
  class: () => import("./ui/class-view").then((module) => module.renderClassView),
  classroom: () => import("./ui/classroom-view").then((module) => module.renderClassroomView),
  missions: () => import("./ui/missions-view").then((module) => module.renderMissionsView),
  duo: () => import("./ui/duo-view").then((module) => module.renderDuoView),
  story: () => import("./ui/story-view").then((module) => module.renderStoryView),
};

const staticRenderers: Partial<Record<RouteName, () => View>> = {
  home: renderHome,
};

function applySharedCode(raw: string): void {
  const params = decodeFx(raw);
  if (params) {
    store.labDraft = cloneParams(params);
    store.rememberLabDraft();
    store.labBanner = {
      tone: "success",
      message: tr(
        "공유된 효과 설정을 불러왔어요. 내 목소리를 준비해 ‘적용해서 듣기’를 눌러 보세요.",
        "Shared effect settings loaded. Prepare your voice and press Apply & listen.",
      ),
    };
  } else {
    store.labDraft = cloneParams(DEFAULT_EFFECT_PARAMS);
    store.labBanner = {
      tone: "error",
      message: tr(
        "공유 링크의 효과 코드를 읽지 못했어요. 기본 설정으로 시작해요.",
        "Could not read the effect code in the shared link. Starting from default settings.",
      ),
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
  document.title = routeTitle(route);
}

async function mountView(route: RouteName): Promise<void> {
  const sequence = ++mountSequence;
  if (currentView) {
    currentView.destroy();
    currentView = null;
  }
  player.stop();
  setActiveNav(route);
  document.title = routeTitle(route);

  const staticRenderer = staticRenderers[route];
  if (staticRenderer) {
    try {
      presentView(route, staticRenderer());
    } catch {
      main!.removeAttribute("aria-busy");
      showFatalFallback();
    }
    return;
  }

  const loader = lazyRenderers[route];
  if (!loader) return;
  // A short loading note is shown only for the few milliseconds a lazy chunk
  // needs on first visit. Offline visits are served from the service worker.
  main!.setAttribute("aria-busy", "true");
  main!.innerHTML = `<p class="route-loading" role="status">${tr("화면을 준비하고 있어요…", "Preparing the screen…")}</p>`;
  try {
    const renderer = await loader();
    if (sequence !== mountSequence) return;
    try {
      presentView(route, renderer());
    } catch {
      main!.removeAttribute("aria-busy");
      showFatalFallback();
    }
  } catch {
    if (sequence !== mountSequence) return;
    main!.removeAttribute("aria-busy");
    main!.innerHTML = tr(
      `<div class="empty-console" role="alert"><h1>화면을 불러오지 못했어요</h1><p>인터넷 연결을 확인한 뒤 다시 시도해 주세요. 이미 한 번 방문한 화면은 오프라인에서도 열려요.</p><p><a class="btn btn--primary" href="#/home">홈으로 돌아가기</a></p></div>`,
      `<div class="empty-console" role="alert"><h1>Could not load this screen</h1><p>Check your connection and try again. Screens you have visited before also open offline.</p><p><a class="btn btn--primary" href="#/home">Back to home</a></p></div>`,
    );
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

let lastLanguage = store.settings.language;
let lastEasyMode = store.settings.easyMode;
let lastSaveProjects = store.settings.saveProjects;
window.addEventListener(SETTINGS_CHANGED_EVENT, (event) => {
  const settings = (event as CustomEvent<typeof store.settings>).detail ?? store.settings;
  const languageChanged = settings.language !== lastLanguage;
  const layoutChanged = settings.easyMode !== lastEasyMode || settings.saveProjects !== lastSaveProjects;
  lastLanguage = settings.language;
  lastEasyMode = settings.easyMode;
  lastSaveProjects = settings.saveProjects;
  if (!languageChanged && !layoutChanged) return;
  if (languageChanged) initShell();
  // Re-render the current screen for language, easy mode or project locker changes.
  // Active recording views keep their state and pick up the change on the next visit.
  const route = parseHash(currentHash()).route;
  if (route !== "record") handleLocation(true);
  else setActiveNav(route);
});

handleLocation(true);

/* ------------------------------------------------------------------ */
/* Service worker registration + new-version banner                    */
/* ------------------------------------------------------------------ */

function showSwUpdateBanner(): void {
  if (document.getElementById("sw-update-banner")) return;
  const banner = document.createElement("div");
  banner.id = "sw-update-banner";
  banner.className = "sw-update-banner";
  banner.setAttribute("role", "status");
  banner.setAttribute("aria-live", "polite");
  const text = document.createElement("span");
  text.textContent = tr(
    "새 버전이 준비됐어요. 새로고침하면 최신 버전으로 바뀌어요.",
    "A new version is ready. Refresh to switch to the latest version.",
  );
  const reload = document.createElement("button");
  reload.type = "button";
  reload.className = "btn btn--primary btn--small";
  reload.textContent = tr("새로고침", "Refresh");
  reload.addEventListener("click", () => window.location.reload());
  const close = document.createElement("button");
  close.type = "button";
  close.className = "icon-btn icon-btn--small";
  close.setAttribute("aria-label", tr("새 버전 안내 닫기", "Dismiss new version notice"));
  close.textContent = "×";
  close.addEventListener("click", () => banner.remove());
  banner.append(text, reload, close);
  document.body.append(banner);
}

// Service worker is generated only in production builds (vite.config.ts).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const swUrl = new URL("sw.js", document.baseURI).href;
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController) showSwUpdateBanner();
    });
    navigator.serviceWorker
      .register(swUrl)
      .then((registration) => {
        if (registration.waiting) showSwUpdateBanner();
        registration.addEventListener("updatefound", () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              showSwUpdateBanner();
            }
          });
        });
      })
      .catch(() => {
        // Offline caching is an enhancement; the app works without it.
      });
  });
}
