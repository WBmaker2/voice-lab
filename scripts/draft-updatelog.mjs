#!/usr/bin/env node
/**
 * Draft the next docs/UPDATELOG.md section from commit subjects since the
 * last commit that changed UPDATELOG.md. By default the draft is printed only;
 * pass --write to insert it under "# 업데이트 내역" (merging into today's
 * section when one already exists).
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const logPath = path.join(root, "docs", "UPDATELOG.md");

function git(args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

let lastLogCommit = "";
try {
  lastLogCommit = git(["log", "-1", "--format=%H", "--", "docs/UPDATELOG.md"]);
} catch {
  lastLogCommit = "";
}
let subjects = [];
try {
  const range = lastLogCommit ? `${lastLogCommit}..HEAD` : "HEAD";
  const raw = git(["log", range, "--no-merges", "--pretty=format:%s"]);
  subjects = raw ? raw.split("\n").map((line) => line.trim()).filter(Boolean) : [];
} catch {
  subjects = [];
}
if (subjects.length === 0) {
  subjects = ["변경 내용을 여기에 적어 주세요."];
}

const lines = subjects.map((subject) => `- ${subject}`);
const draft = `## ${today}\n\n${lines.join("\n")}`;

if (!process.argv.includes("--write")) {
  console.log(draft);
  process.exit(0);
}

const current = readFileSync(logPath, "utf8");
const heading = "# 업데이트 내역";
if (!current.startsWith(heading)) {
  console.error("docs/UPDATELOG.md does not start with '# 업데이트 내역'.");
  process.exit(1);
}
const sectionHeading = `## ${today}`;
let next;
const sectionIndex = current.indexOf(sectionHeading);
if (sectionIndex >= 0) {
  const insertAt = sectionIndex + sectionHeading.length;
  next = `${current.slice(0, insertAt)}\n\n${lines.join("\n")}${current.slice(insertAt)}`;
} else {
  next = current.replace(heading, `${heading}\n\n${draft}`);
}
writeFileSync(logPath, next, "utf8");
console.log(`Updated docs/UPDATELOG.md with ${subjects.length} line(s) under ${sectionHeading}.`);
