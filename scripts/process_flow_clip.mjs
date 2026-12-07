#!/usr/bin/env node
/**
 * Google Flow Raw Video -> Lightweight Production Game Clip Processor
 * Supports:
 *   --mode=scenic-mp4   : Silent H.264 MP4 (yuv420p, faststart, optional --pingpong seamless loop) ~400-650KB
 *   --mode=chroma-webm  : Transparent Alpha WebM (libvpx-vp9, yuva420p + chromakey + despill) ~450-750KB
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function getArg(name, fallback = '') {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const inputPath = getArg('in');
const outputPath = getArg('out');
const mode = getArg('mode', 'scenic-mp4');
const height = parseInt(getArg('height', '760'), 10) || 760;
const fps = parseInt(getArg('fps', '24'), 10) || 24;
const keyColor = getArg('key-color', '0x00FF00');
const pingpong = process.argv.includes('--pingpong');
const maxSeconds = parseFloat(getArg('trim', '5.5')) || 5.5;

if (!inputPath || !outputPath) {
  console.error('Usage: node process_flow_clip.mjs --in=<raw.mp4> --out=<out.mp4|out.webm> [--mode=scenic-mp4|chroma-webm] [--height=760] [--pingpong]');
  process.exit(1);
}

if (!fs.existsSync(inputPath)) {
  console.error(`Input file not found: ${inputPath}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });

const baseTrim = `[0:v]trim=0:${maxSeconds},setpts=PTS-STARTPTS,fps=${fps},scale=-2:${height}:flags=lanczos`;

let vf = '';
if (mode === 'chroma-webm') {
  const keyed = `${baseTrim},format=rgba,chromakey=${keyColor}:0.16:0.06,despill=type=green:mix=0.45`;
  vf = pingpong
    ? `${keyed},split[fwd][rev0];[rev0]reverse[rev];[fwd][rev]concat=n=2:v=1:a=0,format=yuva420p[vout]`
    : `${keyed},format=yuva420p[vout]`;

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      inputPath,
      '-filter_complex',
      vf,
      '-map',
      '[vout]',
      '-an',
      '-c:v',
      'libvpx-vp9',
      '-pix_fmt',
      'yuva420p',
      '-b:v',
      '0',
      '-crf',
      '32',
      '-auto-alt-ref',
      '0',
      outputPath,
    ],
    { stdio: 'inherit' }
  );
} else {
  vf = pingpong
    ? `${baseTrim},split[fwd][rev0];[rev0]reverse[rev];[fwd][rev]concat=n=2:v=1:a=0,format=yuv420p[vout]`
    : `${baseTrim},format=yuv420p[vout]`;

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      inputPath,
      '-filter_complex',
      vf,
      '-map',
      '[vout]',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '25',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outputPath,
    ],
    { stdio: 'inherit' }
  );
}

const outSizeKb = (fs.statSync(outputPath).size / 1024).toFixed(1);
console.log(`✅ Processed Flow clip -> ${outputPath} (${outSizeKb} KB)`);
