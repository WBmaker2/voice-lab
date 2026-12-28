export type ChangelogItem = {
  text: string;
  depth: number;
};

export type ChangelogEntry = {
  date: string;
  items: ChangelogItem[];
};

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

/** Parse `## YYYY-MM-DD` sections with nested `-` bullets into display data. */
export function parseChangelog(markdown: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let current: ChangelogEntry | null = null;

  for (const line of markdown.split(/\r?\n/)) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      current = { date: heading[1].trim(), items: [] };
      entries.push(current);
      continue;
    }
    if (!current) continue;
    const bullet = /^(\s*)[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      const indent = bullet[1].replace(/\t/g, "  ").length;
      const text = cleanInlineMarkdown(bullet[2]);
      if (text) current.items.push({ text, depth: Math.min(3, Math.floor(indent / 2)) });
      continue;
    }
    // Continuation lines (indented plain text) belong to the previous bullet.
    if (/^\s{2,}\S/.test(line) && current.items.length > 0) {
      const extra = cleanInlineMarkdown(line);
      if (extra) current.items[current.items.length - 1].text += ` ${extra}`;
    }
  }

  return entries.filter((entry) => entry.items.length > 0 || /^\d{4}-\d{2}-\d{2}$/.test(entry.date));
}
