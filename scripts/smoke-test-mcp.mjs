#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const targetServer = process.argv.includes('--installed')
  ? path.join(
      process.env.USERPROFILE || process.env.HOME || '',
      '.gemini',
      'config',
      'plugins',
      'agy-google-flow',
      'src',
      'mcp-server.mjs'
    )
  : path.resolve(__dirname, '..', 'src', 'mcp-server.mjs');

const runLive = process.argv.includes('--live');

const child = spawn(process.execPath, [targetServer], {
  stdio: ['pipe', 'pipe', 'pipe']
});

let buffer = '';
const pending = new Map();

child.stdout.setEncoding('utf8');
child.stdout.on('data', chunk => {
  buffer += chunk;
  const lines = buffer.split(/\r?\n/);
  buffer = lines.pop() ?? '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const msg = JSON.parse(line);
    if (Object.hasOwn(msg, 'id') && pending.has(msg.id)) {
      const { resolve } = pending.get(msg.id);
      pending.delete(msg.id);
      resolve(msg);
    }
  }
});

let stderrLog = '';
child.stderr.on('data', d => {
  stderrLog += d.toString();
});

let nextId = 1;
function rpc(method, params = {}, timeoutMs = 25_000) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`RPC ${method} timed out after ${timeoutMs}ms. Stderr: ${stderrLog}`));
    }, timeoutMs);
    pending.set(id, {
      resolve: val => {
        clearTimeout(timer);
        resolve(val);
      }
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

try {
  const initRes = await rpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'smoke-test', version: '1.0.0' }
  });
  if (initRes.result?.serverInfo?.name !== 'agy-google-flow') {
    throw new Error(`Unexpected serverInfo: ${JSON.stringify(initRes)}`);
  }

  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const pingRes = await rpc('ping');
  if (!pingRes.result) {
    throw new Error(`Ping failed: ${JSON.stringify(pingRes)}`);
  }

  const listRes = await rpc('tools/list');
  const toolNames = (listRes.result?.tools || []).map(t => t.name);
  const expected = [
    'flow_auth_status',
    'flow_open_login',
    'flow_generate_image',
    'flow_generate_video',
    'flow_extract_vfx_alpha',
    'flow_process_clip',
    'flow_match_startframe_batch',
    'flow_ui_step'
  ];
  for (const name of expected) {
    if (!toolNames.includes(name)) {
      throw new Error(`Missing expected MCP tool: ${name}`);
    }
  }

  // Test input validation on flow_generate_image without launching Chrome
  const validationRes = await rpc('tools/call', {
    name: 'flow_generate_image',
    arguments: { prompt: '', outputPath: '' }
  });
  const validationPayload = JSON.parse(validationRes.result?.content?.[0]?.text || '{}');
  if (validationPayload.code !== 'PROMPT_REQUIRED') {
    throw new Error(`Expected PROMPT_REQUIRED validation, got: ${JSON.stringify(validationPayload)}`);
  }

  let liveStatus = null;
  if (runLive) {
    const authRes = await rpc('tools/call', {
      name: 'flow_auth_status',
      arguments: {}
    }, 35_000);
    liveStatus = JSON.parse(authRes.result?.content?.[0]?.text || '{}');
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        serverTarget: targetServer,
        serverInfo: initRes.result.serverInfo,
        toolsRegistered: toolNames.length,
        toolNames,
        ...(liveStatus ? { liveStatus } : {})
      },
      null,
      2
    )
  );
} finally {
  child.stdin.end();
}
