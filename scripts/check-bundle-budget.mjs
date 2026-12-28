#!/usr/bin/env node
/**
 * Initial-load bundle budget check.
 *
 * Counts what a first visit downloads before the user opens any lazy room:
 * index.html, the entry JS module, the single stylesheet, and every font the
 * stylesheet requests. Every byte is measured as gzip. Fails when the total
 * exceeds 80 KB or when audio files sneak into the build output.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const BUDGET_BYTES = 80 * 1024;
/** Offline precache includes every lazy room, worker, icon and the teacher kit. */
const PRECACHE_BUDGET_BYTES = 350 * 1024;
const AUDIO_EXT = /\.(mp3|wav|ogg|m4a|aac|flac|opus|webm)$/i;

if (!existsSync(path.join(dist, "index.html"))) {
  console.error("dist/index.html not found. Run `npm run build` first.");
  process.exit(1);
}

const gzipSize = (absolute) => gzipSync(readFileSync(absolute), { level: 9 }).length;
const kb = (bytes) => `${(bytes / 1024).toFixed(2)} KB`;

const html = readFileSync(path.join(dist, "index.html"), "utf8");
const initial = new Map();

// Entry script and stylesheet(s) linked from index.html.
const linkRefs = new Set();
for (const match of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)) {
  const rel = match[1];
  if (rel.startsWith("assets/")) linkRefs.add(rel);
}

const queue = [...linkRefs];
const seen = new Set();
while (queue.length > 0) {
  const rel = queue.shift();
  if (seen.has(rel)) continue;
  seen.add(rel);
  const absolute = path.join(dist, rel);
  if (!existsSync(absolute)) continue;
  initial.set(rel, gzipSize(absolute));
  if (rel.endsWith(".css")) {
    const css = readFileSync(absolute, "utf8");
    for (const match of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      const raw = match[1].trim();
      if (!raw || raw.startsWith("data:") || raw.startsWith("http")) continue;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(rel), raw.split(/[?#]/)[0]));
      if (!seen.has(target) && existsSync(path.join(dist, target))) queue.push(target);
    }
  }
}

const htmlBytes = gzipSize(path.join(dist, "index.html"));
let total = htmlBytes;

console.log("Initial-load gzip budget (limit 80.00 KB):");
console.log(`  ${"index.html".padEnd(52)} ${kb(htmlBytes).padStart(10)}`);
for (const [file, bytes] of [...initial.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${file.padEnd(52)} ${kb(bytes).padStart(10)}`);
  total += bytes;
}
console.log(`  ${"TOTAL".padEnd(52)} ${kb(total).padStart(10)}`);

let failed = false;
if (total > BUDGET_BYTES) {
  console.error(`\nFAIL: initial load exceeds the 80 KB gzip budget by ${kb(total - BUDGET_BYTES)}.`);
  failed = true;
}

// No audio assets may ever be emitted: everything is synthesized or captured at runtime.
const assetsDir = path.join(dist, "assets");
const audioFiles = existsSync(assetsDir) ? readdirSync(assetsDir).filter((name) => AUDIO_EXT.test(name)) : [];
if (audioFiles.length > 0) {
  console.error(`\nFAIL: audio assets found in dist/assets: ${audioFiles.join(", ")}`);
  failed = true;
}

// Total offline precache weight (what the service worker downloads after first paint).
let precacheTotal = 0;
let workerPrecached = false;
if (existsSync(path.join(dist, "sw.js"))) {
  const sw = readFileSync(path.join(dist, "sw.js"), "utf8");
  const match = sw.match(/const PRECACHE = (\[[\s\S]*?\]);/);
  if (match) {
    try {
      const list = JSON.parse(match[1]);
      for (const item of list) {
        const rel = String(item).replace(/^\.\//, "") || "index.html";
        const absolute = path.join(dist, rel);
        if (!existsSync(absolute)) continue;
        if (!rel.endsWith("/") && rel !== "") precacheTotal += gzipSize(absolute);
        if (rel.includes("analysis-worker-")) workerPrecached = true;
      }
      console.log(
        `\nOffline precache (limit ${kb(PRECACHE_BUDGET_BYTES)}): ${list.length} files, ${kb(precacheTotal)} gzip`,
      );
      if (precacheTotal > PRECACHE_BUDGET_BYTES) {
        console.error(`FAIL: offline precache exceeds its budget by ${kb(precacheTotal - PRECACHE_BUDGET_BYTES)}.`);
        failed = true;
      }
    } catch {
      console.error("FAIL: could not parse PRECACHE from dist/sw.js.");
      failed = true;
    }
  } else {
    console.error("FAIL: PRECACHE list not found in dist/sw.js.");
    failed = true;
  }
  if (!workerPrecached) {
    console.error("FAIL: analysis worker chunk is missing from the service worker precache.");
    failed = true;
  }
}

// Required offline assets must be shipped and precached by the generated service worker.
for (const required of ["pcm-recorder-worklet.js", "sw.js", "manifest.webmanifest", "teacher-kit.html"]) {
  if (!existsSync(path.join(dist, required))) {
    console.error(`\nFAIL: dist/${required} is missing.`);
    failed = true;
  }
}
if (existsSync(path.join(dist, "sw.js"))) {
  const sw = readFileSync(path.join(dist, "sw.js"), "utf8");
  if (!sw.includes("pcm-recorder-worklet.js")) {
    console.error("\nFAIL: sw.js does not precache pcm-recorder-worklet.js.");
    failed = true;
  }
  if (!sw.includes("teacher-kit.html")) {
    console.error("\nFAIL: sw.js does not precache teacher-kit.html.");
    failed = true;
  }
}

if (failed) process.exit(1);
console.log(`\nPASS: ${kb(total)} of ${kb(BUDGET_BYTES)} budget used (${kb(BUDGET_BYTES - total)} spare).`);
