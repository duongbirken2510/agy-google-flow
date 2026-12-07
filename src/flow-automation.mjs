import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FLOW_ENTRY_URL,
  ensureFlowPage,
  inspectAuthState
} from './chrome-session.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = path.resolve(__dirname, '..');
const SCRIPTS_DIR = path.join(PLUGIN_ROOT, 'scripts');

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Single-flight mutex so concurrent agent calls never collide on the single persistent Flow tab
let flowQueue = Promise.resolve();
export function withFlowLock(taskFn) {
  const next = flowQueue.then(taskFn, taskFn);
  flowQueue = next.catch(() => {});
  return next;
}

function runNodeScript(scriptName, args = []) {
  const scriptPath = path.join(SCRIPTS_DIR, scriptName);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) {
        resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
      } else {
        const err = new Error(
          `${scriptName} exited with code ${code}: ${(stderr || stdout).trim().slice(-600)}`
        );
        err.code = `SCRIPT_EXIT_${code}`;
        err.stdout = stdout.trim();
        err.stderr = stderr.trim();
        reject(err);
      }
    });
  });
}

function runFfmpegConvert(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    const ext = path.extname(outputPath).toLowerCase();
    const args = ['-y', '-v', 'error', '-i', inputPath];
    if (ext === '.jpg' || ext === '.jpeg') {
      args.push('-q:v', '2');
    }
    args.push(outputPath);
    const child = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', d => { stderr += d.toString(); });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg image convert failed (${code}): ${stderr.slice(-300)}`));
    });
  });
}

function detectImageFormat(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return 'unknown';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return 'unknown';
}

async function saveNormalizedImageBuffer(buf, outputPath) {
  const absOut = path.resolve(outputPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  const actualFmt = detectImageFormat(buf);
  const ext = path.extname(absOut).toLowerCase();
  const wantsJpg = ext === '.jpg' || ext === '.jpeg';
  const wantsPng = ext === '.png';
  const wantsWebp = ext === '.webp';

  const matchesDirectly =
    (wantsJpg && actualFmt === 'jpg') ||
    (wantsPng && actualFmt === 'png') ||
    (wantsWebp && actualFmt === 'webp') ||
    (!wantsJpg && !wantsPng && !wantsWebp);

  if (matchesDirectly || actualFmt === 'unknown') {
    fs.writeFileSync(absOut, buf);
    return absOut;
  }

  const tmpRaw = `${absOut}.raw.${actualFmt}`;
  fs.writeFileSync(tmpRaw, buf);
  try {
    await runFfmpegConvert(tmpRaw, absOut);
  } finally {
    try { fs.unlinkSync(tmpRaw); } catch {}
  }
  return absOut;
}

async function checkGateOrReturnError(page) {
  const auth = await inspectAuthState(page);
  if (auth.blockedByChallenge) {
    return {
      ok: false,
      code: 'CAPTCHA_CHALLENGE_DETECTED',
      error:
        'Google Flow displayed a CAPTCHA or anti-bot security challenge. Automation stopped immediately per safety rules. Ask the user to complete the verification directly in the visible Chrome window, then retry.',
      auth
    };
  }
  if (!auth.signedIn) {
    return {
      ok: false,
      code: 'GOOGLE_FLOW_AUTH_REQUIRED',
      error:
        'Not signed into Google Flow in the persistent Chrome profile yet. Call flow_open_login so the user can sign in once; all future projects and sessions will reuse that login automatically.',
      auth
    };
  }
  return null;
}

export async function flowAuthStatus() {
  return withFlowLock(async () => {
    const { page } = await ensureFlowPage({ navigateToFlow: true, bringToFront: false });
    return await inspectAuthState(page);
  });
}

export async function flowOpenLogin({ waitSeconds = 120 } = {}) {
  return withFlowLock(async () => {
    const clampedWait = Math.max(0, Math.min(300, Number(waitSeconds) || 0));
    const { page, profileDir, cdpPort } = await ensureFlowPage({
      navigateToFlow: true,
      bringToFront: true
    });

    let auth = await inspectAuthState(page);
    if (auth.signedIn) {
      return {
        ...auth,
        message: 'Already signed into Google Flow in the persistent Chrome profile!'
      };
    }

    const deadline = Date.now() + clampedWait * 1000;
    while (Date.now() < deadline) {
      await sleep(2500);
      auth = await inspectAuthState(page);
      if (auth.signedIn) {
        return {
          ...auth,
          message:
            'Google Flow login succeeded and is now persisted permanently in chrome-profile across all workspaces and Antigravity accounts!'
        };
      }
    }

    return {
      ...auth,
      profileDir,
      cdpPort,
      stillWaitingForUserLogin: true,
      message:
        'Persistent Chrome window is open at Google Flow. Please complete Google sign-in in that Chrome window once, then call flow_auth_status or retry your generation tool.'
    };
  });
}

async function clickFirstMatchingElement(page, regexSources, { roleSelector = 'button, [role="tab"], [role="option"], [role="menuitem"], [role="radio"], [role="combobox"], a[role="button"]' } = {}) {
  return await page.evaluate(
    ({ sources, selector }) => {
      const patterns = sources.map(s => new RegExp(s, 'i'));
      const isVisible = el => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return false;
        const st = window.getComputedStyle(el);
        return st.display !== 'none' && st.visibility !== 'hidden' && Number(st.opacity || '1') > 0.05;
      };

      const candidates = Array.from(document.querySelectorAll(selector)).filter(isVisible);
      for (const pat of patterns) {
        const hit = candidates.find(el => {
          const txt = (
            (el.innerText || el.textContent || '') +
            ' ' +
            (el.getAttribute('aria-label') || '') +
            ' ' +
            (el.getAttribute('title') || '')
          )
            .replace(/\s+/g, ' ')
            .trim();
          return pat.test(txt);
        });
        if (hit) {
          hit.click();
          return {
            clicked: true,
            label: ((hit.innerText || hit.textContent || '') + ' ' + (hit.getAttribute('aria-label') || ''))
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 100)
          };
        }
      }
      return { clicked: false };
    },
    { sources: regexSources, selector: roleSelector }
  );
}

async function ensureInsideFlowProject(page, { reuseProject = true } = {}) {
  const initial = await inspectAuthState(page);
  if (initial.inProject) return true;

  if (!page.url().includes('/tools/flow') && !page.url().includes('flow.google.com')) {
    await page.goto(FLOW_ENTRY_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await sleep(2000);
  }

  const afterNav = await inspectAuthState(page);
  if (afterNav.inProject) return true;

  // 1. Prefer reusing an existing Flow project to avoid project-creation rate limits
  if (reuseProject) {
    const clickedExisting = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href*="/tools/flow/project/"]'));
      const visible = links.find(el => {
        const r = el.getBoundingClientRect();
        return r.width > 10 && r.height > 10;
      });
      if (visible) {
        visible.click();
        return true;
      }
      return false;
    });

    if (clickedExisting) {
      const deadline = Date.now() + 12_000;
      while (Date.now() < deadline) {
        await sleep(800);
        const st = await inspectAuthState(page);
        if (st.inProject) return true;
      }
    }
  }

  // 2. Otherwise click "+ Dự án mới" / "New project"
  const newProj = await clickFirstMatchingElement(page, [
    'dự án mới',
    'new project',
    'create project',
    'tạo dự án',
    'create with flow'
  ]);

  if (newProj.clicked) {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      await sleep(800);
      const st = await inspectAuthState(page);
      if (st.inProject) return true;
    }
  }

  return (await inspectAuthState(page)).inProject;
}

async function openSettingsPopoverIfPresent(page) {
  return await clickFirstMatchingElement(page, [
    '^cài đặt$',
    '^settings$',
    'cài đặt đầu ra',
    'output settings',
    'model settings',
    '^tune$'
  ]);
}

async function selectFlowOption(page, patterns, { trySettingsPopover = true } = {}) {
  let res = await clickFirstMatchingElement(page, patterns);
  if (res.clicked) {
    await sleep(350);
    return res;
  }
  if (trySettingsPopover) {
    const opened = await openSettingsPopoverIfPresent(page);
    if (opened.clicked) {
      await sleep(450);
      res = await clickFirstMatchingElement(page, patterns);
      await sleep(350);
      await page.keyboard.press('Escape').catch(() => {});
      await sleep(200);
    }
  }
  return res;
}

async function ensureFlowAgentOff(page) {
  await page.evaluate(() => {
    const toggles = Array.from(
      document.querySelectorAll('[role="switch"], input[type="checkbox"], button[aria-pressed]')
    );
    for (const el of toggles) {
      const containerText = (
        (el.closest('label, div')?.innerText || '') +
        ' ' +
        (el.getAttribute('aria-label') || '')
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (/(tác nhân flow|flow agent)/i.test(containerText)) {
        const isChecked =
          el.getAttribute('aria-checked') === 'true' ||
          el.getAttribute('aria-pressed') === 'true' ||
          el.checked === true;
        if (isChecked) {
          el.click();
        }
      }
    }
  }).catch(() => {});
}

async function configureFlowComposer(page, {
  mode = 'image',
  subMode = '',
  aspectRatio = '9:16',
  model = '',
  disableFlowAgent = true
} = {}) {
  // 1. Mode selection (Image vs Video)
  if (mode === 'image') {
    await selectFlowOption(
      page,
      ['^hình ảnh$', '^tạo hình ảnh$', '^images?$', '^create images?$'],
      { trySettingsPopover: false }
    );
  } else if (mode === 'video') {
    await selectFlowOption(page, ['^videos?$', '^tạo video$'], { trySettingsPopover: false });
    if (subMode === 'frames') {
      await selectFlowOption(
        page,
        ['khung hình', 'frames to video', 'start frame', '^frames$'],
        { trySettingsPopover: false }
      );
    } else if (subMode === 'text') {
      await selectFlowOption(
        page,
        ['từ văn bản sang video', 'text to video'],
        { trySettingsPopover: false }
      );
    }
  }

  // 2. Aspect ratio
  const ratioPatterns =
    aspectRatio === '16:9'
      ? ['16:9', 'khổ ngang', 'landscape']
      : aspectRatio === '1:1'
        ? ['1:1', 'vuông', 'square']
        : ['9:16', 'khổ dọc', 'portrait'];
  await selectFlowOption(page, ratioPatterns, { trySettingsPopover: true });

  // 3. Output count x1 (saves credits & prevents rate limits)
  await selectFlowOption(page, ['^x1$', '^1 đầu ra$', '^1 output$'], { trySettingsPopover: true });

  // 4. Model selection if specified
  if (model) {
    const escaped = model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await selectFlowOption(page, [escaped], { trySettingsPopover: true });
  }

  // 5. Ensure deterministic prompt mode (Flow Agent OFF)
  if (disableFlowAgent) {
    await ensureFlowAgentOff(page);
  }
}

async function confirmCropDialogIfShown(page) {
  await sleep(900);
  const cropped = await clickFirstMatchingElement(page, [
    'cắt và lưu',
    'crop and save',
    'lưu và tiếp tục',
    '^xong$',
    '^done$',
    '^apply$'
  ]);
  if (cropped.clicked) {
    await sleep(900);
  }
}

async function attachFilesInFlow(page, filePaths = [], triggerPatterns = []) {
  const validPaths = filePaths.map(p => path.resolve(p));
  for (const fp of validPaths) {
    if (!fs.existsSync(fp)) {
      throw new Error(`Input file does not exist: ${fp}`);
    }
  }
  if (!validPaths.length) return { attached: 0 };

  // Strategy 1: Direct input[type="file"] if mounted in DOM
  const fileInputs = page.locator('input[type="file"]');
  const inputCount = await fileInputs.count();
  if (inputCount > 0) {
    await fileInputs.last().setInputFiles(validPaths);
    await confirmCropDialogIfShown(page);
    return { attached: validPaths.length, method: 'input[type=file]' };
  }

  // Strategy 2: Click upload / start-frame / ingredient trigger button and intercept filechooser
  const patterns = triggerPatterns.length
    ? triggerPatterns
    : [
        'khung hình đầu',
        'start frame',
        'first frame',
        'thêm thành phần',
        'add ingredient',
        'tải lên',
        'upload',
        '^add$',
        '^\\+$'
      ];

  const chooserPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
  await clickFirstMatchingElement(page, patterns);
  const chooser = await chooserPromise;
  if (chooser) {
    await chooser.setFiles(validPaths);
    await confirmCropDialogIfShown(page);
    return { attached: validPaths.length, method: 'filechooser' };
  }

  // Strategy 3: Re-check if clicking mounted a hidden input[type="file"]
  if ((await fileInputs.count()) > 0) {
    await fileInputs.last().setInputFiles(validPaths);
    await confirmCropDialogIfShown(page);
    return { attached: validPaths.length, method: 'deferred-input' };
  }

  throw new Error(
    'Could not locate file upload input or Start-Frame/Ingredient upload button in current Google Flow view. Use flow_ui_step({ action: "snapshot" }) to inspect visible controls.'
  );
}

async function fillPromptAndSubmit(page, prompt) {
  const filled = await page.evaluate(promptText => {
    const isVisible = el => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height < 16) return false;
      const st = window.getComputedStyle(el);
      return st.display !== 'none' && st.visibility !== 'hidden';
    };

    const boxes = Array.from(
      document.querySelectorAll('textarea, [role="textbox"], [contenteditable="true"]')
    ).filter(isVisible);

    if (!boxes.length) return { ok: false };

    // Pick the primary composer (largest width * height area)
    boxes.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });
    const target = boxes[0];
    target.focus();

    if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') {
      const proto =
        target.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (nativeSetter) nativeSetter.call(target, promptText);
      else target.value = promptText;
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      target.textContent = promptText;
      target.dispatchEvent(new InputEvent('input', { bubbles: true, data: promptText, inputType: 'insertText' }));
    }

    return { ok: true, tag: target.tagName };
  }, prompt);

  if (!filled.ok) {
    throw new Error(
      'Prompt composer textbox was not found on the active Google Flow page. Ensure a Flow project is open.'
    );
  }

  await sleep(450);

  // Click submit/generate button or fall back to Enter key
  const submitted = await clickFirstMatchingElement(page, [
    '^tạo$',
    '^generate$',
    '^gửi$',
    '^submit$',
    'arrow_upward',
    'arrow_forward',
    '^send$'
  ]);

  if (!submitted.clicked) {
    await page.keyboard.press('Enter');
  }

  return { submitted: true, method: submitted.clicked ? submitted.label : 'Enter' };
}

function extractMediaPayloadsFromJson(obj, collector, depth = 0) {
  if (!obj || depth > 9) return;
  if (Array.isArray(obj)) {
    for (const item of obj) extractMediaPayloadsFromJson(item, collector, depth + 1);
    return;
  }
  if (typeof obj !== 'object') return;

  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string') {
      if (
        /(encodedImage|imageBytes|bytesBase64Encoded)/i.test(k) &&
        v.length > 25_000 &&
        /^[A-Za-z0-9+/=\r\n]+$/.test(v.slice(0, 128))
      ) {
        try {
          const buf = Buffer.from(v, 'base64');
          if (buf.length > 18_000) collector.imageBuffers.push(buf);
        } catch {}
      } else if (
        /(encodedVideo|videoBytes)/i.test(k) &&
        v.length > 80_000
      ) {
        try {
          const buf = Buffer.from(v, 'base64');
          if (buf.length > 60_000) collector.videoBuffers.push(buf);
        } catch {}
      } else if (
        /^https:\/\//i.test(v) &&
        (/(fifeUrl|mediaUrl|imageUrl|downloadUrl)/i.test(k) || /googleusercontent\.com|storage\.googleapis\.com/i.test(v))
      ) {
        if (/video|\.mp4/i.test(k + ' ' + v)) collector.videoUrls.add(v);
        else collector.imageUrls.add(v);
      }
    } else if (typeof v === 'object') {
      extractMediaPayloadsFromJson(v, collector, depth + 1);
    }
  }
}

async function fetchUrlBytesViaPageOrNode(page, mediaUrl) {
  // Try inside authenticated Chrome context first (handles blob: and cookie-gated URLs)
  const b64 = await page
    .evaluate(async targetUrl => {
      try {
        const res = await fetch(targetUrl, { credentials: 'include' });
        if (!res.ok) return null;
        const ab = await res.arrayBuffer();
        if (ab.byteLength < 8000) return null;
        const bytes = new Uint8Array(ab);
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        return btoa(binary);
      } catch {
        return null;
      }
    }, mediaUrl)
    .catch(() => null);

  if (b64) {
    return Buffer.from(b64, 'base64');
  }

  if (/^https?:\/\//i.test(mediaUrl)) {
    const res = await fetch(mediaUrl, { signal: AbortSignal.timeout(45_000) });
    if (res.ok) {
      return Buffer.from(await res.arrayBuffer());
    }
  }
  return null;
}

export async function flowGenerateImage({
  prompt,
  outputPath,
  aspectRatio = '9:16',
  model = 'Nano Banana Pro',
  referenceImagePaths = [],
  reuseProject = true,
  timeoutMs = 180_000
} = {}) {
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return { ok: false, code: 'PROMPT_REQUIRED', error: 'prompt is required' };
  }
  if (!outputPath || typeof outputPath !== 'string' || !outputPath.trim()) {
    return { ok: false, code: 'OUTPUT_PATH_REQUIRED', error: 'outputPath is required' };
  }

  return withFlowLock(async () => {
    const { page } = await ensureFlowPage({ navigateToFlow: true, bringToFront: false });
    const gateErr = await checkGateOrReturnError(page);
    if (gateErr) return gateErr;

    const entered = await ensureInsideFlowProject(page, { reuseProject });
    if (!entered) {
      return {
        ok: false,
        code: 'FLOW_PROJECT_ENTER_FAILED',
        error: 'Could not open or create a Google Flow project automatically. Call flow_ui_step({ action: "snapshot" }) to inspect the current dashboard.'
      };
    }

    await configureFlowComposer(page, {
      mode: 'image',
      aspectRatio,
      model,
      disableFlowAgent: true
    });

    if (Array.isArray(referenceImagePaths) && referenceImagePaths.length > 0) {
      await attachFilesInFlow(page, referenceImagePaths, [
        'thêm thành phần',
        'add ingredient',
        'tham chiếu',
        'reference',
        'tải lên',
        'upload',
        '^\\+$'
      ]);
    }

    // Snapshot existing large images before submitting
    const beforeImgs = new Set(
      await page.evaluate(() =>
        Array.from(document.querySelectorAll('img'))
          .map(img => img.currentSrc || img.src)
          .filter(Boolean)
      )
    );

    const collector = {
      imageBuffers: [],
      videoBuffers: [],
      imageUrls: new Set(),
      videoUrls: new Set()
    };

    const onResponse = async response => {
      try {
        const url = response.url();
        const ct = (response.headers()['content-type'] || '').toLowerCase();
        if (response.status() !== 200) return;

        if (
          ct.startsWith('image/') &&
          !url.includes('googleusercontent.com/a/') &&
          !url.endsWith('.svg')
        ) {
          const buf = await response.body();
          if (buf.length >= 28_000) {
            collector.imageBuffers.push(buf);
          }
        } else if (
          ct.includes('json') &&
          (url.includes('aisandbox') || url.includes('labs.google') || url.includes('googleapis.com'))
        ) {
          const text = await response.text();
          if (text && text.length > 1000) {
            const clean = text.startsWith(")]}'") ? text.slice(4) : text;
            const parsed = JSON.parse(clean);
            extractMediaPayloadsFromJson(parsed, collector);
          }
        }
      } catch {}
    };

    page.on('response', onResponse);
    const startedAt = Date.now();
    try {
      await fillPromptAndSubmit(page, prompt.trim());

      const deadline = Date.now() + Math.max(20_000, Math.min(600_000, Number(timeoutMs) || 180_000));
      while (Date.now() < deadline) {
        await sleep(2200);

        const midGate = await checkGateOrReturnError(page);
        if (midGate) return midGate;

        // 1. Direct API base64 / binary high-res buffer captured
        if (collector.imageBuffers.length > 0) {
          // Pick largest buffer (full-res master image rather than thumbnail)
          collector.imageBuffers.sort((a, b) => b.length - a.length);
          const bestBuf = collector.imageBuffers[0];
          const savedPath = await saveNormalizedImageBuffer(bestBuf, outputPath);
          const sizeKB = Number((fs.statSync(savedPath).size / 1024).toFixed(1));
          return {
            ok: true,
            source: 'network-capture',
            outputPath: savedPath,
            sizeKB,
            aspectRatio,
            model,
            durationMs: Date.now() - startedAt
          };
        }

        // 2. Signed API image URL captured
        for (const imgUrl of [...collector.imageUrls]) {
          if (beforeImgs.has(imgUrl)) continue;
          const buf = await fetchUrlBytesViaPageOrNode(page, imgUrl);
          if (buf && buf.length >= 28_000 && detectImageFormat(buf) !== 'unknown') {
            const savedPath = await saveNormalizedImageBuffer(buf, outputPath);
            const sizeKB = Number((fs.statSync(savedPath).size / 1024).toFixed(1));
            return {
              ok: true,
              source: 'api-media-url',
              outputPath: savedPath,
              sizeKB,
              aspectRatio,
              model,
              durationMs: Date.now() - startedAt
            };
          }
        }

        // 3. New large <img> rendered in the Flow workspace DOM
        const newDomSrc = await page.evaluate(existingList => {
          const seen = new Set(existingList);
          const imgs = Array.from(document.querySelectorAll('img')).filter(img => {
            const src = img.currentSrc || img.src || '';
            if (!src || seen.has(src)) return false;
            if (src.includes('googleusercontent.com/a/')) return false;
            return img.complete && (img.naturalWidth >= 384 || img.width >= 200);
          });
          if (!imgs.length) return null;
          imgs.sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight);
          return imgs[0].currentSrc || imgs[0].src;
        }, [...beforeImgs]);

        if (newDomSrc) {
          const buf = await fetchUrlBytesViaPageOrNode(page, newDomSrc);
          if (buf && buf.length >= 24_000 && detectImageFormat(buf) !== 'unknown') {
            const savedPath = await saveNormalizedImageBuffer(buf, outputPath);
            const sizeKB = Number((fs.statSync(savedPath).size / 1024).toFixed(1));
            return {
              ok: true,
              source: 'dom-image',
              outputPath: savedPath,
              sizeKB,
              aspectRatio,
              model,
              durationMs: Date.now() - startedAt
            };
          }
        }
      }

      return {
        ok: false,
        code: 'IMAGE_GENERATION_TIMEOUT',
        error: `Timed out after ${Math.round((Date.now() - startedAt) / 1000)}s waiting for Google Flow image output. Call flow_ui_step({ action: "snapshot" }) to inspect the live Flow tab.`
      };
    } finally {
      page.off('response', onResponse);
    }
  });
}

export async function flowGenerateVideo({
  prompt,
  outputPath,
  startFramePath = '',
  aspectRatio = '9:16',
  model = 'Omni 1.2 Flash',
  postProcess = 'raw',
  targetHeight = 760,
  trimSeconds = 5.5,
  reuseProject = true,
  timeoutMs = 300_000
} = {}) {
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return { ok: false, code: 'PROMPT_REQUIRED', error: 'prompt is required' };
  }
  if (!outputPath || typeof outputPath !== 'string' || !outputPath.trim()) {
    return { ok: false, code: 'OUTPUT_PATH_REQUIRED', error: 'outputPath is required' };
  }
  if (startFramePath && !fs.existsSync(path.resolve(startFramePath))) {
    return {
      ok: false,
      code: 'START_FRAME_NOT_FOUND',
      error: `startFramePath does not exist: ${startFramePath}`
    };
  }

  return withFlowLock(async () => {
    const { page, downloadsDir } = await ensureFlowPage({
      navigateToFlow: true,
      bringToFront: false
    });
    const gateErr = await checkGateOrReturnError(page);
    if (gateErr) return gateErr;

    const entered = await ensureInsideFlowProject(page, { reuseProject });
    if (!entered) {
      return {
        ok: false,
        code: 'FLOW_PROJECT_ENTER_FAILED',
        error: 'Could not open or create a Google Flow project automatically.'
      };
    }

    await configureFlowComposer(page, {
      mode: 'video',
      subMode: startFramePath ? 'frames' : 'text',
      aspectRatio,
      model,
      disableFlowAgent: true
    });

    if (startFramePath) {
      await attachFilesInFlow(page, [path.resolve(startFramePath)], [
        'khung hình đầu',
        'start frame',
        'first frame',
        'khung hình',
        'tải lên',
        'upload',
        '^\\+$'
      ]);
    }

    const beforeVideos = new Set(
      await page.evaluate(() => {
        const urls = [];
        for (const v of document.querySelectorAll('video, video source')) {
          if (v.currentSrc) urls.push(v.currentSrc);
          if (v.src) urls.push(v.src);
        }
        return urls.filter(Boolean);
      })
    );

    const collector = {
      imageBuffers: [],
      videoBuffers: [],
      imageUrls: new Set(),
      videoUrls: new Set()
    };

    const onResponse = async response => {
      try {
        const url = response.url();
        const ct = (response.headers()['content-type'] || '').toLowerCase();
        if (response.status() !== 200 && response.status() !== 206) return;

        if (ct.startsWith('video/') || /\.mp4(\?|$)/i.test(url)) {
          if (url.startsWith('https://')) collector.videoUrls.add(url);
          if (response.status() === 200) {
            const buf = await response.body().catch(() => null);
            if (buf && buf.length >= 80_000) collector.videoBuffers.push(buf);
          }
        } else if (
          ct.includes('json') &&
          (url.includes('aisandbox') || url.includes('labs.google') || url.includes('googleapis.com'))
        ) {
          const text = await response.text();
          if (text && text.length > 500) {
            const clean = text.startsWith(")]}'") ? text.slice(4) : text;
            const parsed = JSON.parse(clean);
            extractMediaPayloadsFromJson(parsed, collector);
          }
        }
      } catch {}
    };

    page.on('response', onResponse);
    const startedAt = Date.now();
    try {
      await fillPromptAndSubmit(page, prompt.trim());

      const deadline = Date.now() + Math.max(45_000, Math.min(900_000, Number(timeoutMs) || 300_000));
      let rawVideoBuf = null;
      let captureSource = '';

      while (Date.now() < deadline && !rawVideoBuf) {
        await sleep(3000);

        const midGate = await checkGateOrReturnError(page);
        if (midGate) return midGate;

        if (collector.videoBuffers.length > 0) {
          collector.videoBuffers.sort((a, b) => b.length - a.length);
          rawVideoBuf = collector.videoBuffers[0];
          captureSource = 'network-video-buffer';
          break;
        }

        for (const vidUrl of [...collector.videoUrls]) {
          if (beforeVideos.has(vidUrl)) continue;
          const buf = await fetchUrlBytesViaPageOrNode(page, vidUrl);
          if (buf && buf.length >= 80_000) {
            rawVideoBuf = buf;
            captureSource = 'api-video-url';
            break;
          }
        }
        if (rawVideoBuf) break;

        const newDomVid = await page.evaluate(existingList => {
          const seen = new Set(existingList);
          const candidates = [];
          for (const v of document.querySelectorAll('video')) {
            const src = v.currentSrc || v.src || v.querySelector('source')?.src || '';
            if (src && !seen.has(src)) candidates.push(src);
          }
          return candidates.length ? candidates[0] : null;
        }, [...beforeVideos]);

        if (newDomVid) {
          const buf = await fetchUrlBytesViaPageOrNode(page, newDomVid);
          if (buf && buf.length >= 80_000) {
            rawVideoBuf = buf;
            captureSource = 'dom-video';
            break;
          }
        }
      }

      if (!rawVideoBuf) {
        return {
          ok: false,
          code: 'VIDEO_GENERATION_TIMEOUT',
          error: `Timed out after ${Math.round((Date.now() - startedAt) / 1000)}s waiting for Google Flow video output. Call flow_ui_step({ action: "snapshot" }) to check progress in the persistent Chrome tab.`
        };
      }

      const absOut = path.resolve(outputPath);
      fs.mkdirSync(path.dirname(absOut), { recursive: true });

      if (!postProcess || postProcess === 'raw') {
        fs.writeFileSync(absOut, rawVideoBuf);
        const sizeKB = Number((fs.statSync(absOut).size / 1024).toFixed(1));
        return {
          ok: true,
          source: captureSource,
          postProcess: 'raw',
          outputPath: absOut,
          sizeKB,
          durationMs: Date.now() - startedAt
        };
      }

      // Save raw MP4 into downloads staging, then run FFmpeg post-processor
      const rawStagePath = path.join(downloadsDir, `flow_raw_${Date.now()}.mp4`);
      fs.writeFileSync(rawStagePath, rawVideoBuf);

      const modeArg = postProcess === 'chroma-webm' ? 'chroma-webm' : 'scenic-mp4';
      const cliArgs = [
        `--in=${rawStagePath}`,
        `--out=${absOut}`,
        `--mode=${modeArg}`,
        `--height=${Number(targetHeight) || 760}`,
        `--trim=${Number(trimSeconds) || 5.5}`
      ];
      if (postProcess === 'pingpong-mp4' || postProcess === 'chroma-webm') {
        cliArgs.push('--pingpong');
      }

      const procRes = await runNodeScript('process_flow_clip.mjs', cliArgs);
      const sizeKB = Number((fs.statSync(absOut).size / 1024).toFixed(1));
      return {
        ok: true,
        source: captureSource,
        postProcess,
        rawVideoPath: rawStagePath,
        outputPath: absOut,
        sizeKB,
        logs: procRes.stdout,
        durationMs: Date.now() - startedAt
      };
    } finally {
      page.off('response', onResponse);
    }
  });
}

export async function flowExtractVfxAlpha({
  inputVideoPath,
  outWebmPath,
  outPngPath = '',
  keyMode = 'green-warm',
  size = 480,
  fps = 22,
  trimSeconds = 4.8,
  crf = 34,
  pingpong = true
} = {}) {
  if (!inputVideoPath || !fs.existsSync(path.resolve(inputVideoPath))) {
    return {
      ok: false,
      code: 'INPUT_VIDEO_NOT_FOUND',
      error: `inputVideoPath not found: ${inputVideoPath}`
    };
  }
  if (!outWebmPath) {
    return { ok: false, code: 'OUT_WEBM_REQUIRED', error: 'outWebmPath is required' };
  }

  const absIn = path.resolve(inputVideoPath);
  const absWebm = path.resolve(outWebmPath);
  const args = [
    `--in=${absIn}`,
    `--out-webm=${absWebm}`,
    `--key=${keyMode}`,
    `--size=${Number(size) || 480}`,
    `--fps=${Number(fps) || 22}`,
    `--trim=${Number(trimSeconds) || 4.8}`,
    `--crf=${Number(crf) || 34}`
  ];
  if (outPngPath) {
    args.push(`--out-png=${path.resolve(outPngPath)}`);
  }
  if (pingpong === false) {
    args.push('--no-pingpong');
  }

  const res = await runNodeScript('extract_ultimatte_alpha.mjs', args);
  const webmKB = Number((fs.statSync(absWebm).size / 1024).toFixed(1));
  const pngKB =
    outPngPath && fs.existsSync(path.resolve(outPngPath))
      ? Number((fs.statSync(path.resolve(outPngPath)).size / 1024).toFixed(1))
      : undefined;

  return {
    ok: true,
    outWebmPath: absWebm,
    webmSizeKB: webmKB,
    ...(outPngPath ? { outPngPath: path.resolve(outPngPath), pngSizeKB: pngKB } : {}),
    keyMode,
    logs: res.stdout
  };
}

export async function flowProcessClip({
  inputVideoPath,
  outputPath,
  mode = 'scenic-mp4',
  height = 760,
  fps = 24,
  trimSeconds = 5.5,
  pingpong = true,
  keyColor = '0x00FF00'
} = {}) {
  if (!inputVideoPath || !fs.existsSync(path.resolve(inputVideoPath))) {
    return {
      ok: false,
      code: 'INPUT_VIDEO_NOT_FOUND',
      error: `inputVideoPath not found: ${inputVideoPath}`
    };
  }
  if (!outputPath) {
    return { ok: false, code: 'OUTPUT_PATH_REQUIRED', error: 'outputPath is required' };
  }

  const absIn = path.resolve(inputVideoPath);
  const absOut = path.resolve(outputPath);
  const args = [
    `--in=${absIn}`,
    `--out=${absOut}`,
    `--mode=${mode}`,
    `--height=${Number(height) || 760}`,
    `--fps=${Number(fps) || 24}`,
    `--trim=${Number(trimSeconds) || 5.5}`,
    `--key-color=${keyColor}`
  ];
  if (pingpong) args.push('--pingpong');

  const res = await runNodeScript('process_flow_clip.mjs', args);
  const sizeKB = Number((fs.statSync(absOut).size / 1024).toFixed(1));
  return {
    ok: true,
    outputPath: absOut,
    sizeKB,
    mode,
    pingpong,
    logs: res.stdout
  };
}

export async function flowMatchStartframeBatch({
  manifestPath,
  downloadsDir,
  outDir,
  height = 760,
  crf = 26,
  trimSeconds = 7.6,
  maxMse = 180,
  workers = 4,
  pingpong = true
} = {}) {
  if (!manifestPath || !fs.existsSync(path.resolve(manifestPath))) {
    return {
      ok: false,
      code: 'MANIFEST_NOT_FOUND',
      error: `manifestPath not found: ${manifestPath}`
    };
  }
  if (!downloadsDir || !outDir) {
    return {
      ok: false,
      code: 'DIRS_REQUIRED',
      error: 'Both downloadsDir and outDir are required'
    };
  }

  const args = [
    `--manifest=${path.resolve(manifestPath)}`,
    `--downloads=${path.resolve(downloadsDir)}`,
    `--out-dir=${path.resolve(outDir)}`,
    `--height=${Number(height) || 760}`,
    `--crf=${Number(crf) || 26}`,
    `--trim=${Number(trimSeconds) || 7.6}`,
    `--max-mse=${Number(maxMse) || 180}`,
    `--workers=${Number(workers) || 4}`
  ];
  if (pingpong === false) args.push('--no-pingpong');

  const res = await runNodeScript('match_startframe_clips.mjs', args);
  return {
    ok: true,
    outDir: path.resolve(outDir),
    logs: res.stdout
  };
}

/**
 * Self-healing UI inspector & interactive step runner on the persistent signed-in Flow tab.
 * Strictly blocked on accounts.google.com and whenever any CAPTCHA challenge is active.
 */
export async function flowUiStep({
  action = 'snapshot',
  url = '',
  selector = '',
  labelRegex = '',
  text = '',
  key = '',
  filePaths = [],
  mediaUrl = '',
  outputPath = ''
} = {}) {
  return withFlowLock(async () => {
    const { page } = await ensureFlowPage({ navigateToFlow: action !== 'navigate', bringToFront: false });
    const auth = await inspectAuthState(page);

    if (auth.blockedByChallenge) {
      return {
        ok: false,
        code: 'CAPTCHA_CHALLENGE_DETECTED',
        error: 'Active CAPTCHA / anti-bot challenge detected. Automation halted; ask the user to complete it manually in Chrome.',
        auth
      };
    }

    if (page.url().includes('accounts.google.com') && action !== 'snapshot') {
      return {
        ok: false,
        code: 'PROTECTED_GOOGLE_LOGIN_PAGE',
        error: 'accounts.google.com cannot be automated. Ask the user to sign in manually in the persistent Chrome window (or call flow_open_login).',
        auth
      };
    }

    if (action === 'navigate') {
      const targetUrl = url || FLOW_ENTRY_URL;
      if (!/^https:\/\/(flow\.google\.com|labs\.google)\b/i.test(targetUrl)) {
        return {
          ok: false,
          code: 'ORIGIN_NOT_ALLOWED',
          error: 'flow_ui_step navigate only permits https://flow.google.com or https://labs.google URLs.'
        };
      }
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await sleep(1500);
      return { ok: true, action, url: page.url(), auth: await inspectAuthState(page) };
    }

    if (action === 'snapshot') {
      const snap = await page.evaluate(() => {
        const isVisible = el => {
          if (!el) return false;
          const r = el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4) return false;
          const st = window.getComputedStyle(el);
          return st.display !== 'none' && st.visibility !== 'hidden';
        };

        const controls = Array.from(
          document.querySelectorAll(
            'button, [role="tab"], [role="combobox"], [role="option"], [role="switch"], a[href*="/tools/flow"], textarea, [role="textbox"], [contenteditable="true"], input[type="file"]'
          )
        )
          .filter(el => el.type === 'file' || isVisible(el))
          .slice(0, 120)
          .map((el, idx) => ({
            idx,
            tag: el.tagName.toLowerCase(),
            role: el.getAttribute('role') || undefined,
            type: el.getAttribute('type') || undefined,
            label: ((el.innerText || el.textContent || '') + ' ' + (el.getAttribute('aria-label') || ''))
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 100),
            href: el.getAttribute('href') || undefined
          }));

        const images = Array.from(document.querySelectorAll('img'))
          .filter(img => isVisible(img) && (img.naturalWidth >= 256 || img.width >= 160))
          .slice(0, 20)
          .map(img => ({
            src: img.currentSrc || img.src,
            width: img.naturalWidth || img.width,
            height: img.naturalHeight || img.height
          }));

        const videos = Array.from(document.querySelectorAll('video'))
          .slice(0, 20)
          .map(v => ({
            src: v.currentSrc || v.src || v.querySelector('source')?.src || '',
            width: v.videoWidth,
            height: v.videoHeight
          }))
          .filter(v => v.src);

        return { controls, images, videos };
      });

      let screenshotSaved = undefined;
      if (outputPath) {
        const absShot = path.resolve(outputPath);
        fs.mkdirSync(path.dirname(absShot), { recursive: true });
        await page.screenshot({ path: absShot, fullPage: false });
        screenshotSaved = absShot;
      }

      return {
        ok: true,
        action: 'snapshot',
        url: page.url(),
        auth,
        ...(screenshotSaved ? { screenshotPath: screenshotSaved } : {}),
        ...snap
      };
    }

    if (action === 'click') {
      if (labelRegex) {
        const res = await clickFirstMatchingElement(page, [labelRegex]);
        await sleep(500);
        return { ok: res.clicked, action, ...res, url: page.url() };
      }
      if (selector) {
        await page.locator(selector).first().click({ timeout: 8000 });
        await sleep(500);
        return { ok: true, action, selector, url: page.url() };
      }
      return { ok: false, code: 'TARGET_REQUIRED', error: 'Provide labelRegex or selector for click' };
    }

    if (action === 'fill') {
      if (selector) {
        await page.locator(selector).first().fill(text, { timeout: 8000 });
        return { ok: true, action, selector };
      }
      const res = await fillPromptAndSubmit(page, text);
      return { ok: true, action: 'fill_and_submit', ...res };
    }

    if (action === 'upload') {
      const res = await attachFilesInFlow(page, filePaths, labelRegex ? [labelRegex] : []);
      return { ok: true, action, ...res };
    }

    if (action === 'press') {
      await page.keyboard.press(key || 'Escape');
      return { ok: true, action, key: key || 'Escape' };
    }

    if (action === 'download_media') {
      if (!mediaUrl || !outputPath) {
        return { ok: false, code: 'ARGS_REQUIRED', error: 'mediaUrl and outputPath are required for download_media' };
      }
      const buf = await fetchUrlBytesViaPageOrNode(page, mediaUrl);
      if (!buf) {
        return { ok: false, code: 'DOWNLOAD_FAILED', error: `Could not fetch bytes from ${mediaUrl}` };
      }
      const ext = path.extname(outputPath).toLowerCase();
      let absSaved;
      if (ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp') {
        absSaved = await saveNormalizedImageBuffer(buf, outputPath);
      } else {
        absSaved = path.resolve(outputPath);
        fs.mkdirSync(path.dirname(absSaved), { recursive: true });
        fs.writeFileSync(absSaved, buf);
      }
      return {
        ok: true,
        action,
        outputPath: absSaved,
        sizeKB: Number((fs.statSync(absSaved).size / 1024).toFixed(1))
      };
    }

    if (action === 'screenshot') {
      if (!outputPath) {
        return { ok: false, code: 'OUTPUT_PATH_REQUIRED', error: 'outputPath is required for screenshot' };
      }
      const absShot = path.resolve(outputPath);
      fs.mkdirSync(path.dirname(absShot), { recursive: true });
      await page.screenshot({ path: absShot, fullPage: false });
      return { ok: true, action, outputPath: absShot };
    }

    return {
      ok: false,
      code: 'UNKNOWN_UI_ACTION',
      error: `Unsupported action "${action}". Supported: snapshot, navigate, click, fill, upload, press, download_media, screenshot.`
    };
  });
}
