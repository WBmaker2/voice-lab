import updateLogRaw from "../../docs/UPDATELOG.md?raw";
import { parseChangelog } from "../domain/changelog";
import { tr } from "../i18n";

/** Build the dated update list from docs/UPDATELOG.md (lazy-loaded chunk). */
export function renderUpdatesInto(list: HTMLElement): void {
  list.replaceChildren();
  const entries = parseChangelog(updateLogRaw);
  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = tr("아직 기록된 업데이트가 없어요.", "No updates recorded yet.");
    list.append(empty);
    return;
  }
  for (const entry of entries) {
    const section = document.createElement("section");
    section.className = "update-entry";
    const heading = document.createElement("h3");
    heading.className = "update-entry__date";
    heading.textContent = entry.date;
    const listEl = document.createElement("ul");
    listEl.className = "update-entry__items";

    let lastTopItem: HTMLLIElement | null = null;
    let nestedList: HTMLUListElement | null = null;
    for (const item of entry.items) {
      const li = document.createElement("li");
      li.textContent = item.text;
      if (item.depth === 0) {
        listEl.append(li);
        lastTopItem = li;
        nestedList = null;
      } else {
        if (!nestedList) {
          nestedList = document.createElement("ul");
          nestedList.className = "update-entry__nested";
          if (lastTopItem) lastTopItem.append(nestedList);
          else listEl.append(nestedList);
        }
        nestedList.append(li);
      }
    }
    section.append(heading, listEl);
    list.append(section);
  }
}
