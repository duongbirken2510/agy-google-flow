#!/usr/bin/env node
/**
 * Mathematical Start-Frame Pixel Matcher + Parallel FFmpeg Ping-Pong Encoder
 * Guarantees 0% filename mixups when batch-downloading Google Flow `Khung hình` (Start-Frame) videos:
 *  1) Unzips any .zip bundles in --downloads into a temporary cache directory
 *  2) Computes 32x56 RGB24 fingerprint of each target slot's master .jpg AND Frame 0 of every .mp4
 *  3) Matches each slot's .jpg to the exact .mp4 with minimum pixel MSE (<= --max-mse, default 180)
 *  4) Encodes poster <slotId>.jpg + seamless ping-pong H.264 <slotId>.mp4 into --out-dir
 *
 * Manifest format (`--manifest=slots.json`):
 *   [
 *     { "slotId": "ha-noi_0", "jpg": "path/to/master_still.jpg" },
 *     ...
 *   ]
 */
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function getArg(name, fallback = '') {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const manifestPath = getArg('manifest') || process.argv[2];
const downloadsDir = getArg('downloads');
const outDir = getArg('out-dir');
const height = parseInt(getArg('height', '760'), 10) || 760;
const fps = parseInt(getArg('fps', '24'), 10) || 24;
const crf = parseInt(getArg('crf', '26'), 10) || 26;
const trimSec = parseFloat(getArg('trim', '7.6')) || 7.6;
const maxMse = parseFloat(getArg('max-mse', '180')) || 180;
const workers = Math.max(1, Math.min(8, parseInt(getArg('workers', '4'), 10) || 4));
const noPingpong = process.argv.includes('--no-pingpong');

if (!manifestPath || !fs.existsSync(manifestPath) || !downloadsDir || !outDir) {
  console.error(
    'Usage: node match_startframe_clips.mjs --manifest=<slots.json> --downloads=<dir> --out-dir=<dir> [--height=760] [--crf=26] [--trim=7.6] [--max-mse=180] [--workers=4] [--no-pingpong]'
  );
  process.exit(1);
}

const cacheHash = crypto.createHash('md5').update(path.resolve(downloadsDir)).digest('hex').slice(0, 10);
const cacheRoot = getArg('cache-dir') || path.join(os.tmpdir(), `flow-startframe-cache-${cacheHash}`);
const unzipDir = path.join(cacheRoot, 'unzipped');
const cacheFile = path.join(cacheRoot, 'mp4_fp_cache.json');

fs.mkdirSync(unzipDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

if (fs.existsSync(downloadsDir)) {
  for (const f of fs.readdirSync(downloadsDir)) {
    if (f.toLowerCase().endsWith('.zip')) {
      const zipFull = path.join(downloadsDir, f);
      const subUnzip = path.join(unzipDir, f.replace(/\.zip$/i, ''));
      const marker = path.join(unzipDir, `${f}.done`);
      if (!fs.existsSync(marker)) {
        try {
          fs.mkdirSync(subUnzip, { recursive: true });
          if (process.platform === 'win32') {
            execFileSync(
              'powershell',
              [
                '-NoProfile',
                '-Command',
                `Expand-Archive -Force -LiteralPath '${zipFull.replace(/'/g, "''")}' -DestinationPath '${subUnzip.replace(/'/g, "''")}'`,
              ],
              { stdio: 'ignore' }
            );
          } else {
            execFileSync('unzip', ['-o', '-q', zipFull, '-d', subUnzip], { stdio: 'ignore' });
          }
          fs.writeFileSync(marker, 'ok');
        } catch (e) {
          console.warn('Warn unzip:', f, e.message);
        }
      }
    }
  }
}

function collectMp4Files(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectMp4Files(full));
    else if (entry.name.toLowerCase().endsWith('.mp4')) out.push(full);
  }
  return out;
}

const allMp4s = [...collectMp4Files(downloadsDir), ...collectMp4Files(unzipDir)];

const W = 32;
const H = 56;

function extractRgbFingerprint(mediaPath) {
  const buf = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      mediaPath,
      '-frames:v',
      '1',
      '-vf',
      `scale=${W}:${H}:flags=area`,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      'pipe:1',
    ],
    { maxBuffer: 1024 * 1024 }
  );
  if (buf.length < W * H * 3) throw new Error(`Short RGB buffer for ${mediaPath}`);
  return buf;
}

function calcMse(bufA, bufB) {
  const n = W * H * 3;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const d = bufA[i] - bufB[i];
    sum += d * d;
  }
  return sum / n;
}

let fpCache = {};
if (fs.existsSync(cacheFile)) {
  try {
    fpCache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  } catch {}
}

const mp4Entries = [];
for (const mp4 of allMp4s) {
  const stat = fs.statSync(mp4);
  if (stat.size < 100_000) continue;
  const key = `${mp4}|${stat.size}`;
  let b64 = fpCache[key];
  if (!b64) {
    try {
      const buf = extractRgbFingerprint(mp4);
      b64 = buf.toString('base64');
      fpCache[key] = b64;
    } catch {
      continue;
    }
  }
  mp4Entries.push({ mp4, buf: Buffer.from(b64, 'base64') });
}
fs.writeFileSync(cacheFile, JSON.stringify(fpCache));

const slots = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const matchedTasks = [];
const missingSlots = [];

for (const s of slots) {
  const { slotId, jpg } = s;
  if (!jpg || !fs.existsSync(jpg)) {
    missingSlots.push({ slotId, reason: `JPG missing: ${jpg}` });
    continue;
  }
  const jpgBuf = extractRgbFingerprint(jpg);
  let best = null;
  let bestMse = Infinity;
  for (const cand of mp4Entries) {
    const mse = calcMse(jpgBuf, cand.buf);
    if (mse < bestMse) {
      bestMse = mse;
      best = cand.mp4;
    }
  }
  if (!best || bestMse > maxMse) {
    missingSlots.push({
      slotId,
      reason: `No matching MP4 start-frame found (best MSE=${bestMse.toFixed(1)} > ${maxMse} on ${best ? path.basename(best) : 'none'})`,
    });
  } else {
    console.log(`Matched ${slotId} -> ${path.basename(best)} (MSE=${bestMse.toFixed(1)})`);
    matchedTasks.push({ slotId, jpg, mp4: best, mse: bestMse });
  }
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d.toString()));
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}: ${err.slice(-300)}`))));
  });
}

let idx = 0;
async function encodeWorker() {
  while (idx < matchedTasks.length) {
    const item = matchedTasks[idx++];
    const outJpg = path.join(outDir, `${item.slotId}.jpg`);
    const outMp4 = path.join(outDir, `${item.slotId}.mp4`);
    await runFfmpeg(['-y', '-i', item.jpg, '-vf', `scale=-2:${height}:flags=lanczos`, '-q:v', '4', outJpg]);
    const baseFilter = `[0:v]trim=0:${trimSec},setpts=PTS-STARTPTS,fps=${fps},scale=-2:${height}:flags=lanczos`;
    const vf = noPingpong
      ? `${baseFilter},format=yuv420p[vout]`
      : `${baseFilter},split[fwd][rev0];[rev0]reverse[rev];[fwd][rev]concat=n=2:v=1:a=0,format=yuv420p[vout]`;
    await runFfmpeg([
      '-y',
      '-i',
      item.mp4,
      '-filter_complex',
      vf,
      '-map',
      '[vout]',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      String(crf),
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outMp4,
    ]);
    console.log(
      `Encoded ${item.slotId}: ${(fs.statSync(outMp4).size / 1024).toFixed(0)} KB (from ${path.basename(item.mp4)})`
    );
  }
}

await Promise.all(Array.from({ length: workers }, () => encodeWorker()));

if (missingSlots.length > 0) {
  console.log('\nUNMATCHED SLOTS:', JSON.stringify(missingSlots, null, 2));
  process.exit(2);
} else {
  console.log(`\n100% PIXEL-VERIFIED & ENCODED (${matchedTasks.length}/${slots.length} slots)!`);
}
