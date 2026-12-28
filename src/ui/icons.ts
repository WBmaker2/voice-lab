export type IconName =
  | "mic"
  | "upload"
  | "play"
  | "pause"
  | "stop"
  | "download"
  | "settings"
  | "help"
  | "close"
  | "arrow-left"
  | "arrow-right"
  | "lock"
  | "check"
  | "x"
  | "image"
  | "flask"
  | "lightbulb"
  | "print"
  | "link"
  | "copy"
  | "reset"
  | "chat"
  | "wave"
  | "shield"
  | "trash"
  | "info"
  | "clock"
  | "sparkle"
  | "headphones"
  | "book"
  | "folder"
  | "alert"
  | "scissors"
  | "pin"
  | "volume"
  | "chipmunk"
  | "giant"
  | "robot"
  | "cave"
  | "phone"
  | "space"
  | "bathroom"
  | "chorus"
  | "whisper";

/** Hand-drawn 24×24 stroke icons. No emoji or icon font is loaded. */
const ICON_PATHS: Record<IconName, string> = {
  mic: '<path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3"/><path d="M9 21h6"/>',
  upload:
    '<path d="M12 16V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  play: '<path d="M7.5 4.8v14.4L19.5 12 7.5 4.8Z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/>',
  download:
    '<path d="M12 4v12"/><path d="m7.5 11.5 4.5 4.5 4.5-4.5"/><path d="M4 20h16"/>',
  settings:
    '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.9 2.1c-.9.6-1.5 1.1-1.5 2.1"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  "arrow-left": '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  "arrow-right": '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.2" fill="currentColor" stroke="none"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  image:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-4.5L5 20"/>',
  flask:
    '<path d="M9 3h6M10 3v6l-5.2 8.8A2 2 0 0 0 6.5 21h11a2 2 0 0 0 1.7-3.2L14 9V3"/><path d="M7.5 15h9"/>',
  lightbulb:
    '<path d="M9 18h6M10 21h4"/><path d="M8.2 14.5a6 6 0 1 1 7.6 0c-.8.7-1.3 1.5-1.3 2.5h-5c0-1-.5-1.8-1.3-2.5Z"/>',
  print:
    '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/><circle cx="17" cy="12" r=".8" fill="currentColor" stroke="none"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/>',
  reset: '<path d="M4 5v5h5"/><path d="M4.8 10A8 8 0 1 1 6 16.5"/>',
  chat: '<path d="M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3.2A2 2 0 0 1 4 13V5Z"/><path d="M20 9a2 2 0 0 1 1 1.7V17a2 2 0 0 1-1.2 1.8L19 21v-2.5h-3"/>',
  wave: '<path d="M2 12h3l2-6 3 12 3-8.5 2.3 5.5 1.7-3H22"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.4 3 7.7 7.5 9.5 4.5-1.8 7.5-5.1 7.5-9.5V6L12 3Z"/><path d="m8.8 12 2.2 2.2 4.2-4.5"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l.8 12.2A1.8 1.8 0 0 0 9.1 21h5.8a1.8 1.8 0 0 0 1.8-1.8L17.5 7"/><path d="M10 11v5M14 11v5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".9" fill="currentColor" stroke="none"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  sparkle:
    '<path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z"/><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"/>',
  headphones:
    '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="7" rx="2"/><rect x="17" y="13" width="4" height="7" rx="2"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5Z"/><path d="M4 19a2.5 2.5 0 0 1 2.5-2.5H20"/><path d="M8 7h8M8 10.5h5"/>',
  folder:
    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
  alert:
    '<path d="M12 3.8 2.8 19.5h18.4L12 3.8Z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>',
  scissors:
    '<circle cx="6" cy="6" r="2.6"/><circle cx="6" cy="18" r="2.6"/><path d="m8.2 7.6 12 9.4M8.2 16.4l12-9.4"/>',
  pin: '<path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21Z"/><circle cx="12" cy="10" r="2.3"/>',
  volume:
    '<path d="M4 9.5v5h3.6l4.9 4V5.5l-4.9 4H4Z"/><path d="M16 9.2a4 4 0 0 1 0 5.6M18.6 6.6a7.6 7.6 0 0 1 0 10.8"/>',
  chipmunk:
    '<path d="M13.5 2.5 5.5 13h5.2L9 21.5l8.5-12h-5.3l.8-7Z"/><path d="M3.5 6.5h3.2M2.5 10.5h3"/>',
  giant:
    '<path d="m2.5 19 6.5-10.5 4 6 2.5-3.8L21.5 19h-19Z"/><path d="M3.5 21h17"/><path d="M7.5 13.5h3"/>',
  robot:
    '<rect x="4" y="8" width="16" height="12" rx="2.5"/><path d="M12 8V4.5"/><circle cx="12" cy="3.3" r="1.2"/><circle cx="9" cy="13" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="13" r="1.1" fill="currentColor" stroke="none"/><path d="M9 17h6"/><path d="M2 12v4M22 12v4"/>',
  cave: '<path d="M3 21V12a9 9 0 0 1 18 0v9"/><path d="M7 21v-8a5 5 0 0 1 10 0v8"/><path d="M11 21v-3a1 1 0 0 1 2 0v3"/>',
  phone:
    '<path d="M21.5 16.7v2.9a2 2 0 0 1-2.2 2 19.6 19.6 0 0 1-8.6-3.1 19.3 19.3 0 0 1-6-6A19.6 19.6 0 0 1 1.6 3.9 2 2 0 0 1 3.6 1.8h2.9a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L7.5 9.6a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.9 2.1Z"/>',
  space:
    '<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="10.4" ry="4" transform="rotate(-22 12 12)"/><circle cx="19.2" cy="5.8" r="1" fill="currentColor" stroke="none"/>',
  bathroom:
    '<path d="M12 3s5.2 5.8 5.2 9.5a5.2 5.2 0 0 1-10.4 0C6.8 8.8 12 3 12 3Z"/><path d="M4 21h16"/><path d="M9.8 12.2c.2-1.1.9-1.8 1.7-2.4"/>',
  chorus:
    '<circle cx="7" cy="8.2" r="2"/><circle cx="12" cy="6.2" r="2.4"/><circle cx="17" cy="8.2" r="2"/><path d="M3.2 19.2a3.8 3.8 0 0 1 7.4 0M8.3 19.2a3.8 3.8 0 0 1 7.4 0M13.4 19.2a3.8 3.8 0 0 1 7.4 0"/>',
  whisper:
    '<path d="M3 8h10a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 12h15a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 16h7"/>',
};

export function icon(name: IconName, size = 20, className = ""): string {
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name]}</svg>`;
}

/** Brand mark: a stylised oscilloscope trace inside a rounded console badge. */
export function brandMark(size = 36): string {
  return `<svg class="brand-mark" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <rect x="1.5" y="1.5" width="37" height="37" rx="9" fill="var(--brand-mark-bg)" stroke="var(--brand-mark-border)" stroke-width="1.5"/>
    <path d="M7 21h4.2l2.6-8.2 4.4 15 3.6-11 2.4 4.2H33" stroke="var(--brand-mark-fg)" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="8" cy="11" r="1.8" fill="var(--accent-2)"/>
    <circle cx="32" cy="11" r="1.8" fill="var(--accent-3)"/>
  </svg>`;
}
