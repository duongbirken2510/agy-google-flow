#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const homeIdx = process.argv.indexOf('--home');
const homeDir = homeIdx >= 0 && process.argv[homeIdx + 1]
  ? path.resolve(process.argv[homeIdx + 1])
  : os.homedir();

const targetPluginDir = path.join(homeDir, '.gemini', 'config', 'plugins', 'agy-google-flow');
const pluginDataDir = path.join(homeDir, '.gemini', 'antigravity', 'plugin_data', 'agy-google-flow');
const purgeProfile = process.argv.includes('--purge-profile');

if (fs.existsSync(targetPluginDir)) {
  fs.rmSync(targetPluginDir, { recursive: true, force: true });
  console.log(`✅ Removed plugin directory: ${targetPluginDir}`);
} else {
  console.log(`ℹ️ Plugin directory not found: ${targetPluginDir}`);
}

if (purgeProfile && fs.existsSync(pluginDataDir)) {
  fs.rmSync(pluginDataDir, { recursive: true, force: true });
  console.log(`🗑️ Purged persistent Chrome profile & plugin data: ${pluginDataDir}`);
} else {
  console.log(`🔒 Preserved persistent Google Flow Chrome profile at: ${pluginDataDir}`);
  console.log('   (Pass --purge-profile if you also want to delete saved Chrome cookies.)');
}
