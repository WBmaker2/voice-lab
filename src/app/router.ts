import { getLanguage } from "../i18n";
import { NAVIGATE_EVENT } from "./events";

export type RouteName =
  | "home"
  | "record"
  | "result"
  | "lab"
  | "help"
  | "quiz"
  | "class"
  | "classroom"
  | "missions"
  | "duo"
  | "story";

export type ParsedLocation = {
  route: RouteName;
  hash: string;
  sharedCode?: string;
  unknown?: boolean;
};

const ROUTES: readonly RouteName[] = [
  "home",
  "record",
  "result",
  "lab",
  "help",
  "quiz",
  "class",
  "classroom",
  "missions",
  "duo",
  "story",
];

export const ROUTE_TITLES: Record<RouteName, string> = {
  home: "목소리 변신 연구소",
  record: "녹음 · 목소리 변신 연구소",
  result: "변신 결과 · 목소리 변신 연구소",
  lab: "실험실 · 목소리 변신 연구소",
  help: "소리 원리 · 목소리 변신 연구소",
  quiz: "소리 원리 퀴즈 · 목소리 변신 연구소",
  class: "수업 카드 · 목소리 변신 연구소",
  classroom: "수업 모드 · 목소리 변신 연구소",
  missions: "탐구 미션 · 목소리 변신 연구소",
  duo: "대화 장면 · 목소리 변신 연구소",
  story: "스토리 보드 · 목소리 변신 연구소",
};

const ROUTE_TITLES_EN: Record<RouteName, string> = {
  home: "Voice Lab",
  record: "Record · Voice Lab",
  result: "Result · Voice Lab",
  lab: "Workbench · Voice Lab",
  help: "Sound guide · Voice Lab",
  quiz: "Sound quiz · Voice Lab",
  class: "Lesson card · Voice Lab",
  classroom: "Class mode · Voice Lab",
  missions: "Inquiry missions · Voice Lab",
  duo: "Dialogue scene · Voice Lab",
  story: "Story board · Voice Lab",
};

/** Localized document title for the active route. */
export function routeTitle(route: RouteName): string {
  return getLanguage() === "en" ? ROUTE_TITLES_EN[route] : ROUTE_TITLES[route];
}

function decodeSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function normalizeHash(input: string): string {
  let value = String(input ?? "").trim();
  if (!value || value === "#" || value === "#/" || value === "/") return "#/home";
  if (value.startsWith("#fx=")) return value;
  if (value.startsWith("fx=")) return `#${value}`;
  if (value.startsWith("#/")) return value;
  if (value.startsWith("#")) value = value.slice(1);
  if (value.startsWith("/")) value = value.slice(1);
  if (value.startsWith("fx=")) return `#${value}`;
  return `#/${value}`;
}

export function parseHash(hash: string): ParsedLocation {
  const raw = hash || "";
  if (raw.startsWith("#fx=")) {
    return { route: "lab", hash: raw, sharedCode: raw };
  }
  const path = raw.replace(/^#\/?/, "").split("?")[0].replace(/\/+$/, "");
  const decoded = decodeSafe(path);
  if (!decoded || decoded === "home") return { route: "home", hash: raw || "#/home" };
  if ((ROUTES as readonly string[]).includes(decoded)) {
    return { route: decoded as RouteName, hash: raw };
  }
  return { route: "home", hash: raw, unknown: true };
}

/** Synchronously navigate: pushState + custom event (no hashchange delay). */
export function navigate(path: string, options: { replace?: boolean } = {}): void {
  const hash = normalizeHash(path);
  if (options.replace) history.replaceState(null, "", hash);
  else history.pushState(null, "", hash);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

export function replaceHashSilently(hash: string): void {
  history.replaceState(null, "", normalizeHash(hash));
}

export function currentHash(): string {
  return window.location.hash || "#/home";
}
