#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_ROOT = path.resolve(__dirname, '..');

function resolveHomeDir() {
  const idx = process.argv.indexOf('--home');
  if (idx >= 0 && process.argv[idx + 1]) {
    return path.resolve(process.argv[idx + 1]);
  }
  return os.homedir();
}

const homeDir = resolveHomeDir();
const targetPluginDir = path.join(homeDir, '.gemini', 'config', 'plugins', 'agy-google-flow');
const pluginDataDir = path.join(homeDir, '.gemini', 'antigravity', 'plugin_data', 'agy-google-flow');
const chromeProfileDir = path.join(pluginDataDir, 'chrome-profile');
const downloadsDir = path.join(pluginDataDir, 'downloads');

const ITEMS_TO_COPY = [
  'plugin.json',
  'mcp_config.json',
  'package.json',
  'package-lock.json',
  'README.md',
  'INSTALL_AGENT.md',
  'LICENSE',
  'assets',
  'docs',
  'rules',
  'skills',
  'scripts',
  'src'
];

fs.mkdirSync(targetPluginDir, { recursive: true });
fs.mkdirSync(chromeProfileDir, { recursive: true });
fs.mkdirSync(downloadsDir, { recursive: true });

for (const item of ITEMS_TO_COPY) {
  const srcPath = path.join(SOURCE_ROOT, item);
  if (!fs.existsSync(srcPath)) continue;
  const dstPath = path.join(targetPluginDir, item);
  if (path.resolve(srcPath) === path.resolve(dstPath)) continue;
  fs.rmSync(dstPath, { recursive: true, force: true });
  fs.cpSync(srcPath, dstPath, { recursive: true });
}

execSync('npm install --omit=dev --no-audit --no-fund', {
  cwd: targetPluginDir,
  stdio: 'inherit'
});

const pkg = JSON.parse(fs.readFileSync(path.join(targetPluginDir, 'plugin.json'), 'utf8'));
console.log(`\n✅ Installed ${pkg.displayName || pkg.name} v${pkg.version}`);
console.log(`   Plugin directory : ${targetPluginDir}`);
console.log(`   Chrome profile   : ${chromeProfileDir}`);
console.log('   Next step        : In Antigravity, ask the agent to run flow_open_login once to sign into Google Flow.');
