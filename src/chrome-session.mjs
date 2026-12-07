import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

export const FLOW_ENTRY_URL = 'https://flow.google.com';
export const DEFAULT_CDP_PORT = 9422;

export function resolveDataDir() {
  const customDir = (process.env.AGY_FLOW_DATA_DIR || '').trim();
  if (customDir && !customDir.includes('${')) {
    return path.resolve(customDir);
  }
  const pluginData = (process.env.PLUGIN_DATA || '').trim();
  if (pluginData && !pluginData.includes('${')) {
    return path.resolve(pluginData);
  }
  return path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'agy-google-flow');
}

export function resolveProfileDir() {
  const customProfile = (process.env.AGY_FLOW_PROFILE_DIR || '').trim();
  if (customProfile && !customProfile.includes('${')) {
    return path.resolve(customProfile);
  }
  return path.join(resolveDataDir(), 'chrome-profile');
}

export function resolveDownloadsDir() {
  return path.join(resolveDataDir(), 'downloads');
}

export function resolveCdpPort() {
  const raw = Number(process.env.AGY_FLOW_CDP_PORT);
  if (Number.isInteger(raw) && raw >= 1024 && raw <= 65535) {
    return raw;
  }
  return DEFAULT_CDP_PORT;
}

export function findChromeExecutable() {
  const envPath = (process.env.AGY_FLOW_CHROME_PATH || '').trim();
  if (envPath && fs.existsSync(envPath)) {
    return envPath;
  }

  const candidates = [];
  if (process.platform === 'win32') {
    const programFiles = process.env['PROGRAMFILES'] || 'C:\\Program Files';
    const programFilesX86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
    const localAppData = process.env['LOCALAPPDATA'] || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(
      path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      path.join(os.homedir(), 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium-browser',
      '/usr/bin/chromium',
      '/snap/bin/chromium'
    );
  }

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  if (process.platform !== 'win32') {
    for (const bin of ['google-chrome', 'google-chrome-stable', 'chromium-browser', 'chromium']) {
      try {
        const hit = execFileSync('which', [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        if (hit && fs.existsSync(hit)) return hit;
      } catch {}
    }
  }

  throw new Error(
    'Google Chrome executable was not found. Install Google Chrome or set AGY_FLOW_CHROME_PATH to your Chrome binary.'
  );
}

export async function fetchCdpVersion(port = resolveCdpPort()) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
      signal: AbortSignal.timeout(1500)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function launchPersistentChrome({
  startUrl = FLOW_ENTRY_URL,
  cdpPort = resolveCdpPort(),
  profileDir = resolveProfileDir()
} = {}) {
  const existing = await fetchCdpVersion(cdpPort);
  if (existing) {
    return { alreadyRunning: true, cdpPort, profileDir, versionInfo: existing };
  }

  const chromePath = findChromeExecutable();
  const downloadsDir = resolveDownloadsDir();
  fs.mkdirSync(profileDir, { recursive: true });
  fs.mkdirSync(downloadsDir, { recursive: true });

  // CRITICAL: Do NOT pass --enable-automation, --headless, or security-weakening flags.
  // A genuine user Chrome process preserves Google Account login trust and persists cookies cleanly.
  const args = [
    `--remote-debugging-port=${cdpPort}`,
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1440,960',
    startUrl
  ];

  const child = spawn(chromePath, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: false
  });
  child.unref();

  const deadline = Date.now() + 16_000;
  while (Date.now() < deadline) {
    const info = await fetchCdpVersion(cdpPort);
    if (info) {
      return { alreadyRunning: false, chromePath, cdpPort, profileDir, versionInfo: info };
    }
    await sleep(350);
  }

  throw new Error(
    `Launched Chrome (${chromePath}) with profile ${profileDir}, but CDP port 127.0.0.1:${cdpPort} did not respond within 16s.`
  );
}

let cachedBrowser = null;
let cachedCdpPort = null;

export async function connectFlowBrowser(cdpPort = resolveCdpPort()) {
  if (cachedBrowser && cachedBrowser.isConnected() && cachedCdpPort === cdpPort) {
    return cachedBrowser;
  }
  await launchPersistentChrome({ cdpPort });
  cachedBrowser = await chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`);
  cachedCdpPort = cdpPort;
  cachedBrowser.on('disconnected', () => {
    if (cachedCdpPort === cdpPort) {
      cachedBrowser = null;
    }
  });
  return cachedBrowser;
}

function isFlowOrGoogleUrl(url = '') {
  return (
    url.includes('labs.google') ||
    url.includes('flow.google.com') ||
    url.includes('accounts.google.com')
  );
}

export async function ensureFlowPage({
  navigateToFlow = true,
  bringToFront = false
} = {}) {
  const cdpPort = resolveCdpPort();
  const profileDir = resolveProfileDir();
  const downloadsDir = resolveDownloadsDir();
  fs.mkdirSync(downloadsDir, { recursive: true });

  const browser = await connectFlowBrowser(cdpPort);
  const contexts = browser.contexts();
  const context = contexts[0] || (await browser.newContext({ acceptDownloads: true }));

  const pages = context.pages();
  let page = pages.find(p => isFlowOrGoogleUrl(p.url()));

  if (!page) {
    page = pages.find(p => {
      const u = p.url();
      return u === 'about:blank' || u.startsWith('chrome://newtab') || u.startsWith('edge://newtab');
    });
  }

  if (!page) {
    page = pages[0] || (await context.newPage());
  }

  // Configure Chrome download directory to our deterministic plugin_data/downloads folder
  try {
    const cdpSession = await context.newCDPSession(page);
    await cdpSession.send('Browser.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: downloadsDir,
      eventsEnabled: true
    });
  } catch {}

  const currentUrl = page.url();
  if (navigateToFlow && !isFlowOrGoogleUrl(currentUrl)) {
    await page.goto(FLOW_ENTRY_URL, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await sleep(1200);
  }

  if (bringToFront) {
    await page.bringToFront().catch(() => {});
  }

  return {
    browser,
    context,
    page,
    cdpPort,
    profileDir,
    downloadsDir
  };
}

/**
 * Strictly passive read-only inspection of the active Flow/Google page.
 * NEVER clicks, types, or interacts with accounts.google.com or any CAPTCHA / anti-bot challenge.
 */
export async function inspectAuthState(page) {
  const url = page.url();
  const profileDir = resolveProfileDir();
  const cdpPort = resolveCdpPort();

  if (url.includes('accounts.google.com')) {
    return {
      ok: true,
      signedIn: false,
      inProject: false,
      blockedByChallenge: false,
      state: 'google_login_page',
      url,
      title: await page.title().catch(() => ''),
      profileDir,
      cdpPort,
      hint: 'Google sign-in page is open in the persistent Chrome window. Ask the user to complete sign-in once in that Chrome window, or call flow_open_login.'
    };
  }

  if (url.includes('/sorry/index') || url.includes('ipv4.google.com/sorry')) {
    return {
      ok: true,
      signedIn: false,
      inProject: false,
      blockedByChallenge: true,
      state: 'challenge_blocked',
      url,
      title: await page.title().catch(() => ''),
      profileDir,
      cdpPort,
      hint: 'Google unusual-traffic / CAPTCHA gate is active. STOP immediately and ask the user to complete it manually in the visible Chrome window.'
    };
  }

  const domState = await page.evaluate(() => {
    const isVisible = el => {
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return false;
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity || '1') > 0.05;
    };

    // Detect active modal CAPTCHA challenges (distinguished from passive corner grecaptcha-badge)
    const challengeFrames = Array.from(
      document.querySelectorAll(
        'iframe[src*="recaptcha/api2/bframe"], iframe[src*="recaptcha/enterprise/bframe"], iframe[src*="hcaptcha.com"], iframe[src*="challenges.cloudflare.com"]'
      )
    );
    const activeChallenge = challengeFrames.some(frame => {
      const rect = frame.getBoundingClientRect();
      return isVisible(frame) && rect.width > 220 && rect.height > 220;
    });

    const href = window.location.href;
    const inProjectUrl = /\/tools\/flow\/project\//i.test(href);

    const textboxes = Array.from(
      document.querySelectorAll('textarea, [role="textbox"], [contenteditable="true"]')
    ).filter(isVisible);

    const buttons = Array.from(
      document.querySelectorAll('button, a[role="button"], a')
    ).filter(isVisible);

    const buttonLabels = buttons
      .map(b => ((b.innerText || b.textContent || '') + ' ' + (b.getAttribute('aria-label') || '')).replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    const hasNewProjectBtn = buttonLabels.some(t =>
      /(dự án mới|new project|create project|tạo dự án)/i.test(t)
    );

    const hasProjectLinks = Array.from(document.querySelectorAll('a[href*="/tools/flow/project/"]')).some(isVisible);

    const hasGoogleAvatar = Boolean(
      document.querySelector(
        'img[src*="googleusercontent.com/a"], [aria-label*="Google Account"], [aria-label*="Tài khoản Google"], a[href*="SignOutOptions"]'
      )
    );

    const hasExplicitSignIn = buttons.some(b => {
      const txt = (b.innerText || b.textContent || '').replace(/\s+/g, ' ').trim();
      return /^(sign in|đăng nhập|sign in with google|đăng nhập bằng google)$/i.test(txt);
    });

    const inProject = inProjectUrl || (textboxes.length > 0 && /\/tools\/flow/i.test(href));
    const signedIn = Boolean(
      !activeChallenge &&
      (inProject || hasNewProjectBtn || hasProjectLinks || (hasGoogleAvatar && !hasExplicitSignIn))
    );

    return {
      title: document.title || '',
      activeChallenge,
      inProject,
      hasNewProjectBtn,
      hasProjectLinks,
      hasGoogleAvatar,
      hasExplicitSignIn,
      textboxCount: textboxes.length,
      signedIn
    };
  }).catch(() => ({
    title: '',
    activeChallenge: false,
    inProject: false,
    hasNewProjectBtn: false,
    hasProjectLinks: false,
    hasGoogleAvatar: false,
    hasExplicitSignIn: false,
    textboxCount: 0,
    signedIn: false
  }));

  if (domState.activeChallenge) {
    return {
      ok: true,
      signedIn: false,
      inProject: domState.inProject,
      blockedByChallenge: true,
      state: 'challenge_blocked',
      url,
      title: domState.title,
      profileDir,
      cdpPort,
      hint: 'A visible CAPTCHA / anti-bot verification challenge is active in Google Flow. STOP immediately and ask the user to complete it directly in the Chrome window.'
    };
  }

  return {
    ok: true,
    signedIn: domState.signedIn,
    inProject: domState.inProject,
    blockedByChallenge: false,
    state: domState.signedIn ? (domState.inProject ? 'ready_in_project' : 'ready_dashboard') : 'signed_out',
    url,
    title: domState.title,
    details: {
      hasNewProjectBtn: domState.hasNewProjectBtn,
      hasProjectLinks: domState.hasProjectLinks,
      hasGoogleAvatar: domState.hasGoogleAvatar,
      textboxCount: domState.textboxCount
    },
    profileDir,
    cdpPort,
    hint: domState.signedIn
      ? 'Authenticated in persistent Google Flow Chrome profile. Ready across all workspaces and Antigravity accounts.'
      : 'Not signed into Google Flow yet. Call flow_open_login so the user can sign in once in the persistent Chrome window.'
  };
}
