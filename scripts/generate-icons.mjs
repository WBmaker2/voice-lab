import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public", "icons");

function iconSvg({ rounded = true, maskable = false } = {}) {
  const pad = maskable ? 64 : 0;
  const content = `
    <g transform="translate(${pad} ${pad}) scale(${(512 - pad * 2) / 512})">
      <circle cx="256" cy="256" r="178" fill="#0d2336" stroke="#1d4c5c" stroke-width="8"/>
      <circle cx="256" cy="256" r="150" fill="none" stroke="#1d4c5c" stroke-width="2" stroke-dasharray="4 12" opacity=".7"/>
      <path d="M102 268h46l22-92 38 164 30-112 23 64 18-24h129" fill="none" stroke="#3cf2c6" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="128" cy="146" r="15" fill="#ffd166"/>
      <circle cx="384" cy="146" r="15" fill="#ff5c93"/>
    </g>`;
  const bg = maskable
    ? `<rect width="512" height="512" fill="#07101c"/>`
    : `<rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="#07101c"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <radialGradient id="glow" cx="50%" cy="42%" r="62%">
        <stop offset="0%" stop-color="#12364a"/>
        <stop offset="100%" stop-color="#07101c"/>
      </radialGradient>
    </defs>
    ${bg}
    <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="url(#glow)" opacity=".9"/>
    ${content}
  </svg>`;
}

await mkdir(outDir, { recursive: true });
const jobs = [
  { file: "icon-192.png", svg: iconSvg(), size: 192 },
  { file: "icon-512.png", svg: iconSvg(), size: 512 },
  { file: "icon-maskable-512.png", svg: iconSvg({ rounded: false, maskable: true }), size: 512 },
  { file: "apple-touch-icon.png", svg: iconSvg({ rounded: false }), size: 180 },
];

for (const job of jobs) {
  await sharp(Buffer.from(job.svg)).resize(job.size, job.size).png().toFile(path.join(outDir, job.file));
  console.log("generated", job.file);
}
