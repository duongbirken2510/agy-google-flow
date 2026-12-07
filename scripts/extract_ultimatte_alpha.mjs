#!/usr/bin/env node
/**
 * Ultimatte Closed-Form Linear Spill-Unmixing VP9 Alpha WebM (`yuva420p`) & PNG-32 Extractor
 * Solves exact foreground translucency & unmixed RGB (`P = alpha * F + (1 - alpha) * BG`)
 * with per-frame 4-corner auto background sampling so muted/shifted AI green/blue screens
 * render with ZERO green/olive/blue fringe over bright stage backgrounds!
 *
 * Key modes (`--key=`):
 *   - `green-warm` (default): Gold, red, white, warm amber subjects on #00FF00 green screen (e.g. Dragon, Lion, Crown)
 *   - `green-cool`          : Purple, violet, icy sapphire subjects on #00FF00 green screen (e.g. Mystic Smoke, Diamond)
 *   - `blue`                : Subjects containing emerald/jade green leaves or costumes on #0047FF cobalt blue screen (e.g. Peony)
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function getArg(name, fallback = '') {
  const p = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(p));
  return hit ? hit.slice(p.length) : fallback;
}

const inMp4 = getArg('in');
const outWebm = getArg('out-webm');
const outPng = getArg('out-png');
const keyMode = getArg('key', 'green-warm'); // 'green-warm' | 'green-cool' | 'blue'
const outSize = parseInt(getArg('size', '480'), 10) || 480;
const fps = parseInt(getArg('fps', '22'), 10) || 22;
const maxSec = parseFloat(getArg('trim', '4.8')) || 4.8;
const crf = parseInt(getArg('crf', '34'), 10) || 34;
const noPingpong = process.argv.includes('--no-pingpong');

if (!inMp4 || !outWebm) {
  console.error(
    'Usage: node extract_ultimatte_alpha.mjs --in=<raw.mp4> --out-webm=<out.webm> [--out-png=<out.png>] [--key=green-warm|green-cool|blue] [--size=480] [--fps=22] [--trim=4.8] [--crf=34] [--no-pingpong]'
  );
  process.exit(1);
}

if (!fs.existsSync(inMp4)) {
  console.error(`Input file not found: ${inMp4}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(path.resolve(outWebm)), { recursive: true });
if (outPng) fs.mkdirSync(path.dirname(path.resolve(outPng)), { recursive: true });

const probe = execFileSync(
  'ffprobe',
  ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', inMp4],
  { encoding: 'utf8' }
).trim();
const [origW, origH] = probe.split('x').map((n) => parseInt(n, 10));
const workW = Math.max(500, Math.min(720, outSize + 60));
const workH = Math.round(((origH / origW) * workW) / 2) * 2;

const rawFramesBuf = execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-i',
    inMp4,
    '-vf',
    `trim=0:${maxSec},setpts=PTS-STARTPTS,fps=${fps},scale=${workW}:${workH}:flags=lanczos`,
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgb24',
    'pipe:1',
  ],
  { maxBuffer: 512 * 1024 * 1024 }
);

const frameBytes = workW * workH * 3;
const frameCount = Math.floor(rawFramesBuf.length / frameBytes);

function sampleCornerBg(buf, offset) {
  let sumR = 0,
    sumG = 0,
    sumB = 0,
    cnt = 0;
  const pad = 16;
  const corners = [
    [6, 6],
    [workW - pad - 6, 6],
    [6, workH - pad - 6],
    [workW - pad - 6, workH - pad - 6],
  ];
  for (const [cx, cy] of corners) {
    for (let dy = 0; dy < pad; dy += 2) {
      for (let dx = 0; dx < pad; dx += 2) {
        const idx = offset + ((cy + dy) * workW + (cx + dx)) * 3;
        sumR += buf[idx];
        sumG += buf[idx + 1];
        sumB += buf[idx + 2];
        cnt++;
      }
    }
  }
  return [sumR / cnt, sumG / cnt, sumB / cnt];
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function computePixelKey(r, g, b, bgR, bgG, bgB) {
  if (keyMode === 'blue') {
    const refBg = 0.62 * bgR + 0.62 * bgG;
    const denom = Math.max(25, bgB - refBg);
    const refPx = 0.62 * r + 0.62 * g;
    const bgFrac = (b - refPx) / denom;
    let alpha = 1 - bgFrac;
    if (alpha < 0.08) return [0, 0, 0, 0];
    alpha = Math.min(1, smoothstep(0.06, 0.96, alpha));
    const safeA = Math.max(0.18, alpha);
    const fgR = (r - (1 - alpha) * bgR) / safeA;
    const fgG = (g - (1 - alpha) * bgG) / safeA;
    let fgB = (b - (1 - alpha) * bgB) / safeA;
    const capB = Math.max(fgR, fgG) * 1.02 + 4;
    if (fgB > capB) fgB = capB;
    return [fgR, fgG, fgB, alpha];
  }

  const wR = keyMode === 'green-cool' ? 0.76 : 0.8;
  const wB = keyMode === 'green-cool' ? 0.44 : 0.24;
  const refBg = wR * bgR + wB * bgB;
  const denom = Math.max(25, bgG - refBg);
  const refPx = wR * r + wB * b;
  const bgFrac = (g - refPx) / denom;
  let alpha = 1 - bgFrac;

  if (g < bgG * 0.58 && r + b < bgG * 0.85) {
    const darkAlpha = smoothstep(bgG * 0.65, bgG * 0.32, g);
    alpha = Math.max(alpha, darkAlpha);
  }

  if (alpha < 0.08) return [0, 0, 0, 0];
  alpha = Math.min(1, smoothstep(0.07, 0.96, alpha));

  const safeA = Math.max(0.18, alpha);
  const fgR = (r - (1 - alpha) * bgR) / safeA;
  let fgG = (g - (1 - alpha) * bgG) / safeA;
  const fgB = (b - (1 - alpha) * bgB) / safeA;

  const spillCap =
    keyMode === 'green-cool'
      ? Math.max(0.82 * fgR + 0.22 * fgB, 0.45 * fgR + 0.62 * fgB) + 5
      : 0.82 * fgR + 0.22 * fgB + 4;
  if (fgG > spillCap) fgG = spillCap;

  return [fgR, fgG, fgB, alpha];
}

let minX = workW,
  maxX = 0,
  minY = workH,
  maxY = 0;

for (let f = 0; f < frameCount; f += 4) {
  const off = f * frameBytes;
  const [bgR, bgG, bgB] = sampleCornerBg(rawFramesBuf, off);
  for (let y = 14; y < workH - 14; y += 2) {
    for (let x = 14; x < workW - 14; x += 2) {
      const i = off + (y * workW + x) * 3;
      const [, , , a] = computePixelKey(rawFramesBuf[i], rawFramesBuf[i + 1], rawFramesBuf[i + 2], bgR, bgG, bgB);
      if (a > 0.22) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
}

if (maxX <= minX || maxY <= minY) {
  minX = 40;
  maxX = workW - 40;
  minY = Math.floor(workH * 0.2);
  maxY = Math.floor(workH * 0.8);
}

const cx = (minX + maxX) * 0.5;
const cy = (minY + maxY) * 0.5;
const boxSpan = Math.max(maxX - minX, maxY - minY);
const cropSpan = Math.round(boxSpan * 1.15);
const halfSpan = cropSpan * 0.5;

console.log(`Ultimatte bbox: (${minX},${minY})->(${maxX},${maxY}), cropSpan=${cropSpan}, frames=${frameCount}`);

const rgbaFrameBytes = outSize * outSize * 4;
const processedFrames = new Array(frameCount);

for (let f = 0; f < frameCount; f++) {
  const off = f * frameBytes;
  const [bgR, bgG, bgB] = sampleCornerBg(rawFramesBuf, off);
  const outBuf = Buffer.allocUnsafe(rgbaFrameBytes);

  for (let oy = 0; oy < outSize; oy++) {
    const sy = Math.round(cy - halfSpan + ((oy + 0.5) / outSize) * cropSpan);
    const ny = (oy / (outSize - 1)) * 2 - 1;

    for (let ox = 0; ox < outSize; ox++) {
      const dstIdx = (oy * outSize + ox) * 4;
      const sx = Math.round(cx - halfSpan + ((ox + 0.5) / outSize) * cropSpan);

      if (sx < 2 || sx >= workW - 2 || sy < 2 || sy >= workH - 2) {
        outBuf[dstIdx] = 0;
        outBuf[dstIdx + 1] = 0;
        outBuf[dstIdx + 2] = 0;
        outBuf[dstIdx + 3] = 0;
        continue;
      }

      const nx = (ox / (outSize - 1)) * 2 - 1;
      const rad = Math.sqrt(nx * nx + ny * ny);
      const borderMask = 1 - smoothstep(0.9, 0.995, rad);
      if (borderMask <= 0.002) {
        outBuf[dstIdx] = 0;
        outBuf[dstIdx + 1] = 0;
        outBuf[dstIdx + 2] = 0;
        outBuf[dstIdx + 3] = 0;
        continue;
      }

      const srcIdx = off + (sy * workW + sx) * 3;
      const [fgR, fgG, fgB, rawA] = computePixelKey(
        rawFramesBuf[srcIdx],
        rawFramesBuf[srcIdx + 1],
        rawFramesBuf[srcIdx + 2],
        bgR,
        bgG,
        bgB
      );
      const a = rawA * borderMask;
      if (a < 0.02) {
        outBuf[dstIdx] = 0;
        outBuf[dstIdx + 1] = 0;
        outBuf[dstIdx + 2] = 0;
        outBuf[dstIdx + 3] = 0;
      } else {
        outBuf[dstIdx] = Math.max(0, Math.min(255, Math.round(fgR)));
        outBuf[dstIdx + 1] = Math.max(0, Math.min(255, Math.round(fgG)));
        outBuf[dstIdx + 2] = Math.max(0, Math.min(255, Math.round(fgB)));
        outBuf[dstIdx + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
      }
    }
  }
  processedFrames[f] = outBuf;
}

if (outPng) {
  const heroIdx = Math.min(frameCount - 1, 12);
  const encPng = spawn(
    'ffmpeg',
    [
      '-y',
      '-v',
      'error',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${outSize}x${outSize}`,
      '-i',
      'pipe:0',
      '-frames:v',
      '1',
      outPng,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] }
  );
  await new Promise((res, rej) => {
    encPng.on('close', (c) => (c === 0 ? res() : rej(new Error(`PNG ${c}`))));
    encPng.stdin.end(processedFrames[heroIdx]);
  });
}

const encWebm = spawn(
  'ffmpeg',
  [
    '-y',
    '-v',
    'error',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    `${outSize}x${outSize}`,
    '-r',
    String(fps),
    '-i',
    'pipe:0',
    '-an',
    '-c:v',
    'libvpx-vp9',
    '-pix_fmt',
    'yuva420p',
    '-b:v',
    '0',
    '-crf',
    String(crf),
    '-deadline',
    'good',
    '-cpu-used',
    '3',
    '-auto-alt-ref',
    '0',
    outWebm,
  ],
  { stdio: ['pipe', 'inherit', 'inherit'] }
);

const webmDone = new Promise((res, rej) => {
  encWebm.on('close', (c) => (c === 0 ? res() : rej(new Error(`WebM ${c}`))));
});

for (let f = 0; f < frameCount; f++) {
  if (!encWebm.stdin.write(processedFrames[f])) {
    await new Promise((r) => encWebm.stdin.once('drain', r));
  }
}
if (!noPingpong) {
  for (let f = frameCount - 2; f >= 1; f--) {
    if (!encWebm.stdin.write(processedFrames[f])) {
      await new Promise((r) => encWebm.stdin.once('drain', r));
    }
  }
}
encWebm.stdin.end();
await webmDone;

const webmKb = (fs.statSync(outWebm).size / 1024).toFixed(1);
console.log(`Ultimatte Alpha WebM -> ${outWebm} (${webmKb} KB)`);
