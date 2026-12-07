#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  flowAuthStatus,
  flowOpenLogin,
  flowGenerateImage,
  flowGenerateVideo,
  flowExtractVfxAlpha,
  flowProcessClip,
  flowMatchStartframeBatch,
  flowUiStep
} from './flow-automation.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, '..');

// Keep stdout 100% pure JSON-RPC 2.0 frames by redirecting accidental console.log calls to stderr
const rawStdoutWrite = process.stdout.write.bind(process.stdout);
console.log = (...args) => {
  try {
    process.stderr.write(args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ') + '\n');
  } catch {}
};

function readVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'package.json'), 'utf8'));
    if (typeof pkg?.version === 'string' && pkg.version.trim()) return pkg.version.trim();
  } catch {}
  return '1.0.0';
}

export const SERVER_INFO = {
  name: 'agy-google-flow',
  version: readVersion()
};

export const TOOLS = [
  {
    name: 'flow_auth_status',
    description:
      'Check whether the persistent Google Flow Chrome profile (~/.gemini/antigravity/plugin_data/agy-google-flow/chrome-profile) is running and signed into Google Flow (https://flow.google.com). Always call this first before generating assets if login status is unknown.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'flow_open_login',
    description:
      'Bring the persistent Google Chrome window to the foreground at https://flow.google.com so the user can sign into their Google AI account ONCE. Passively waits up to waitSeconds for login completion (never touches accounts.google.com or CAPTCHAs). Once signed in, cookies persist across all projects, workspaces, and Antigravity account switches.',
    inputSchema: {
      type: 'object',
      properties: {
        waitSeconds: {
          type: 'integer',
          description: 'Seconds to passively wait for the user to finish signing in (default 120, max 300). Set 0 to open immediately without waiting.'
        }
      },
      additionalProperties: false
    }
  },
  {
    name: 'flow_generate_image',
    description:
      'Generate a studio still image in Google Flow (Nano Banana Pro) using the shared persistent Chrome session and save it directly to outputPath. Supports optional referenceImagePaths (ingredients) for face-consistent multi-tier character upgrades, plus chroma green (#00FF00) or cobalt blue (#0047FF) studio prompts for VFX mascots.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'Detailed English prompt for Google Flow Image generation. For portraits, include "generous 18% headroom above the head/crown".'
        },
        outputPath: {
          type: 'string',
          description: 'Absolute local file path where the generated image (.jpg, .png, or .webp) will be saved.'
        },
        aspectRatio: {
          type: 'string',
          enum: ['9:16', '16:9', '1:1'],
          description: 'Target aspect ratio (default "9:16" for vertical stages/portraits).'
        },
        model: {
          type: 'string',
          description: 'Google Flow image model label (default "Nano Banana Pro").'
        },
        referenceImagePaths: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional absolute paths to local reference portrait/ingredient images for face-consistent multi-tier wardrobes.'
        },
        reuseProject: {
          type: 'boolean',
          description: 'Reuse an existing open Google Flow project to avoid rate-limit checks (default true).'
        },
        timeoutMs: {
          type: 'integer',
          description: 'Maximum generation wait time in milliseconds (default 180000).'
        }
      },
      required: ['prompt', 'outputPath'],
      additionalProperties: false
    }
  },
  {
    name: 'flow_generate_video',
    description:
      'Generate a 720p video in Google Flow (Omni 1.2 Flash / Veo 3.1) using the shared persistent Chrome session. Pass startFramePath (Stage-A master still) for locked-tripod Start-Frame ("Khung hình") motion with zero face drift, and optionally compress directly into a lightweight seamless ping-pong MP4 or chroma WebM.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'Motion prompt. For UI-aligned characters/mascots, begin with "Static locked tripod camera, zero zoom, zero pan..."'
        },
        outputPath: {
          type: 'string',
          description: 'Absolute local file path where the output .mp4 or .webm will be saved.'
        },
        startFramePath: {
          type: 'string',
          description: 'Optional absolute path to the Stage-A master .jpg/.png image to attach as Start Frame ("Khung hình"). Strongly recommended for characters and VFX.'
        },
        aspectRatio: {
          type: 'string',
          enum: ['9:16', '16:9'],
          description: 'Video aspect ratio (default "9:16").'
        },
        model: {
          type: 'string',
          description: 'Google Flow video model label (default "Omni 1.2 Flash").'
        },
        postProcess: {
          type: 'string',
          enum: ['raw', 'scenic-mp4', 'pingpong-mp4', 'chroma-webm'],
          description: 'Optional automatic FFmpeg post-processing: "raw" saves original Flow MP4; "pingpong-mp4" encodes a silent faststart ~500-900KB seamless ping-pong H.264 loop; "scenic-mp4" encodes forward-only H.264; "chroma-webm" encodes chromakeyed VP9 yuva420p.'
        },
        targetHeight: {
          type: 'integer',
          description: 'Output video height in pixels when postProcess != "raw" (default 760; use 1280 for full-bleed stage backgrounds).'
        },
        trimSeconds: {
          type: 'number',
          description: 'Clip trim duration in seconds before optional ping-pong reversal (default 5.5).'
        },
        reuseProject: {
          type: 'boolean',
          description: 'Reuse an existing open Google Flow project (default true).'
        },
        timeoutMs: {
          type: 'integer',
          description: 'Maximum generation wait time in milliseconds (default 300000).'
        }
      },
      required: ['prompt', 'outputPath'],
      additionalProperties: false
    }
  },
  {
    name: 'flow_extract_vfx_alpha',
    description:
      'Run the Ultimatte Closed-Form Linear Spill-Unmixing alpha extractor on a chroma green (#00FF00) or cobalt blue (#0047FF) Google Flow .mp4 video to produce a zero-fringe transparent VP9 Alpha .webm (yuva420p, ~200-450 KB) and optional crisp PNG-32 mascot sprite.',
    inputSchema: {
      type: 'object',
      properties: {
        inputVideoPath: {
          type: 'string',
          description: 'Absolute path to the raw chroma-background .mp4 video.'
        },
        outWebmPath: {
          type: 'string',
          description: 'Absolute path for the output transparent VP9 yuva420p .webm file.'
        },
        outPngPath: {
          type: 'string',
          description: 'Optional absolute path to also extract a crisp transparent PNG-32 still icon.'
        },
        keyMode: {
          type: 'string',
          enum: ['green-warm', 'green-cool', 'blue'],
          description: '"green-warm" for gold/red/white/amber subjects on #00FF00; "green-cool" for purple/violet/sapphire subjects on #00FF00; "blue" for green-foliage/jade subjects on #0047FF.'
        },
        size: {
          type: 'integer',
          description: 'Square output resolution in pixels (default 480).'
        },
        fps: {
          type: 'integer',
          description: 'Output frame rate (default 22).'
        },
        trimSeconds: {
          type: 'number',
          description: 'Seconds to trim before ping-pong loop (default 4.8).'
        },
        crf: {
          type: 'integer',
          description: 'VP9 CRF quality factor (default 34).'
        },
        pingpong: {
          type: 'boolean',
          description: 'Encode seamless forward+reverse ping-pong loop (default true).'
        }
      },
      required: ['inputVideoPath', 'outWebmPath'],
      additionalProperties: false
    }
  },
  {
    name: 'flow_process_clip',
    description:
      'Compress a raw 8-15 MB Google Flow .mp4 video into a lightweight 400-900 KB silent +faststart yuv420p H.264 .mp4 (with optional seamless ping-pong loop) or VP9 chroma-webm.',
    inputSchema: {
      type: 'object',
      properties: {
        inputVideoPath: {
          type: 'string',
          description: 'Absolute path to input raw .mp4 file.'
        },
        outputPath: {
          type: 'string',
          description: 'Absolute path to output .mp4 or .webm file.'
        },
        mode: {
          type: 'string',
          enum: ['scenic-mp4', 'chroma-webm'],
          description: 'Encoding mode (default "scenic-mp4").'
        },
        height: {
          type: 'integer',
          description: 'Target height in pixels (default 760; use 1280 for full-bleed palace/stage backgrounds).'
        },
        fps: {
          type: 'integer',
          description: 'Target FPS (default 24).'
        },
        trimSeconds: {
          type: 'number',
          description: 'Trim duration in seconds (default 5.5).'
        },
        pingpong: {
          type: 'boolean',
          description: 'Create seamless forward+reverse loop (default true).'
        },
        keyColor: {
          type: 'string',
          description: 'Hex chroma key color when mode="chroma-webm" (default "0x00FF00").'
        }
      },
      required: ['inputVideoPath', 'outputPath'],
      additionalProperties: false
    }
  },
  {
    name: 'flow_match_startframe_batch',
    description:
      'Batch pixel-match a manifest of Stage-A master .jpg stills against a folder of downloaded Google Flow .mp4 / .zip clips using 32x56 RGB24 MSE fingerprinting (0% filename mixups), and encode <slotId>.jpg + seamless ping-pong <slotId>.mp4 across parallel FFmpeg workers.',
    inputSchema: {
      type: 'object',
      properties: {
        manifestPath: {
          type: 'string',
          description: 'Absolute path to JSON manifest: [{ "slotId": "ha-noi_0", "jpg": "/abs/path/master.jpg" }, ...]'
        },
        downloadsDir: {
          type: 'string',
          description: 'Absolute path to folder containing raw downloaded .mp4 or .zip files.'
        },
        outDir: {
          type: 'string',
          description: 'Absolute output folder for matched <slotId>.jpg and <slotId>.mp4 files.'
        },
        height: {
          type: 'integer',
          description: 'Target video height in pixels (default 760).'
        },
        crf: {
          type: 'integer',
          description: 'H.264 CRF value (default 26).'
        },
        trimSeconds: {
          type: 'number',
          description: 'Max forward duration before ping-pong (default 7.6).'
        },
        maxMse: {
          type: 'number',
          description: 'Maximum allowed RGB24 pixel MSE threshold (default 180).'
        },
        workers: {
          type: 'integer',
          description: 'Parallel FFmpeg workers 1..8 (default 4).'
        },
        pingpong: {
          type: 'boolean',
          description: 'Encode seamless ping-pong loop (default true).'
        }
      },
      required: ['manifestPath', 'downloadsDir', 'outDir'],
      additionalProperties: false
    }
  },
  {
    name: 'flow_ui_step',
    description:
      'Self-healing UI inspector and direct controller for the persistent signed-in Google Flow Chrome tab. Use this if Google Flow updates its button labels or if you need custom batch UI actions (snapshot controls/media, navigate within flow.google.com/labs.google, click, fill, upload, press, download_media, screenshot) without ever opening a logged-out browser.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['snapshot', 'navigate', 'click', 'fill', 'upload', 'press', 'download_media', 'screenshot'],
          description: 'UI action to execute on the persistent Google Flow tab.'
        },
        url: {
          type: 'string',
          description: 'Target https://flow.google.com or https://labs.google URL when action="navigate".'
        },
        labelRegex: {
          type: 'string',
          description: 'Case-insensitive regex matching button/tab text or aria-label for action="click" or "upload".'
        },
        selector: {
          type: 'string',
          description: 'CSS/Playwright selector for action="click" or "fill".'
        },
        text: {
          type: 'string',
          description: 'Prompt or input text when action="fill".'
        },
        key: {
          type: 'string',
          description: 'Keyboard key (e.g. "Escape", "Enter") when action="press".'
        },
        filePaths: {
          type: 'array',
          items: { type: 'string' },
          description: 'Absolute local file paths when action="upload".'
        },
        mediaUrl: {
          type: 'string',
          description: 'Image/video src URL from snapshot when action="download_media".'
        },
        outputPath: {
          type: 'string',
          description: 'Absolute file path to save output when action="download_media", "screenshot", or optional screenshot in "snapshot".'
        }
      },
      required: ['action'],
      additionalProperties: false
    }
  }
];

function writeJsonRpc(msg) {
  try {
    rawStdoutWrite(JSON.stringify(msg) + '\n');
  } catch {}
}

function sendResult(id, result) {
  writeJsonRpc({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  writeJsonRpc({ jsonrpc: '2.0', id, error });
}

async function executeTool(name, args) {
  switch (name) {
    case 'flow_auth_status':
      return await flowAuthStatus();
    case 'flow_open_login':
      return await flowOpenLogin(args);
    case 'flow_generate_image':
      return await flowGenerateImage(args);
    case 'flow_generate_video':
      return await flowGenerateVideo(args);
    case 'flow_extract_vfx_alpha':
      return await flowExtractVfxAlpha(args);
    case 'flow_process_clip':
      return await flowProcessClip(args);
    case 'flow_match_startframe_batch':
      return await flowMatchStartframeBatch(args);
    case 'flow_ui_step':
      return await flowUiStep(args);
    default:
      return {
        ok: false,
        code: 'UNKNOWN_TOOL',
        error: `Unknown tool: ${name}`
      };
  }
}

async function dispatchMessage(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
    sendError(null, -32600, 'Invalid Request');
    return;
  }

  const hasId = Object.hasOwn(msg, 'id') && msg.id !== undefined;
  const id = hasId ? msg.id : null;
  const method = typeof msg.method === 'string' ? msg.method : '';
  const params = msg.params && typeof msg.params === 'object' ? msg.params : {};

  if (!hasId) {
    // JSON-RPC notifications (e.g., notifications/initialized, notifications/cancelled)
    return;
  }

  if (method === 'initialize') {
    const requestedVersion =
      typeof params.protocolVersion === 'string' && params.protocolVersion.trim()
        ? params.protocolVersion.trim()
        : '2024-11-05';
    sendResult(id, {
      protocolVersion: requestedVersion,
      capabilities: {
        tools: {}
      },
      serverInfo: SERVER_INFO
    });
    return;
  }

  if (method === 'ping') {
    sendResult(id, {});
    return;
  }

  if (method === 'tools/list') {
    sendResult(id, { tools: TOOLS });
    return;
  }

  if (method === 'tools/call') {
    const name = typeof params.name === 'string' ? params.name : '';
    const args =
      params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
        ? params.arguments
        : {};
    try {
      const payload = await executeTool(name, args);
      sendResult(id, {
        isError: payload?.ok === false,
        content: [
          {
            type: 'text',
            text: JSON.stringify(payload, null, 2)
          }
        ]
      });
    } catch (err) {
      sendResult(id, {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: false,
                code: err?.code || 'TOOL_EXCEPTION',
                error: err?.message || String(err)
              },
              null,
              2
            )
          }
        ]
      });
    }
    return;
  }

  sendError(id, -32601, `Method not found: ${method}`);
}

export function startStdioServer() {
  process.stdout.on('error', () => {});

  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        sendError(null, -32700, 'Parse error');
        continue;
      }
      dispatchMessage(parsed).catch(err => {
        if (parsed && Object.hasOwn(parsed, 'id')) {
          sendError(parsed.id, -32603, err?.message || 'Internal error');
        }
      });
    }
  });

  process.stdin.on('end', () => {
    const trailing = buffer.trim();
    if (trailing) {
      try {
        const parsed = JSON.parse(trailing);
        dispatchMessage(parsed).finally(() => process.exit(0));
        return;
      } catch {}
    }
    process.exit(0);
  });
}

startStdioServer();
