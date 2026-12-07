# Agy Google Flow (`agy-google-flow`)

**Antigravity Plugin + Persistent Chrome Profile MCP Server** for generating studio AI images (`Nano Banana Pro`), locked-tripod `720p` videos (`Omni 1.2 Flash` / `Veo 3.1`), and zero-fringe transparent `VP9 yuva420p` WebM + `PNG-32` VFX mascots with **Google Flow** (`https://flow.google.com`) — **sign in ONCE, reuse across every project and every Antigravity account.**

---

## Why This Plugin Exists (Vì sao cần `agy-google-flow`?)

By default, Antigravity's built-in browser isolates cookies **per Antigravity account** (`Isolated persistent profile per Antigravity account`). Whenever you switch Antigravity accounts for model quota or spin up fresh agent sessions across workspaces, agents lose their Google Flow session and ask you to log into `accounts.google.com` again.

**`agy-google-flow` solves this permanently:**
- Spawns your real OS **Google Chrome** (`chrome.exe` / `Google Chrome.app` — **zero** `--enable-automation` flags) attached to **one dedicated persistent profile** at:
  ```text
  ~/.gemini/antigravity/plugin_data/agy-google-flow/chrome-profile
  ```
- Exposes a local Stdio MCP server (`agy-google-flow_flow`) over Chrome DevTools Protocol (`127.0.0.1:9422`) with a **single-flight mutex** and **single-tab project reuse** so concurrent agents never trigger `reCAPTCHA Enterprise` rate-limit gates.
- Bundles the complete **`google-flow-studio`** skill, **`rules/AGENTS.md`** routing rule, and **3 FFmpeg / Ultimatte Closed-Form Alpha post-processors**.

```mermaid
flowchart LR
  A["Any Project / Any Antigravity Account"] --> B["MCP Server: agy-google-flow_flow"]
  B -->|"CDP 127.0.0.1:9422 (Single-Flight Queue)"| C["Real Google Chrome (Persistent Profile)"]
  C --> D["Google Flow (Nano Banana Pro + Omni 1.2 Flash / Veo)"]
  D --> E["FFmpeg & Ultimatte Alpha Post-Processors"]
  E --> F["400-900KB Ping-Pong MP4 / Zero-Fringe VP9 Alpha WebM + PNG-32"]
```

---

## Prerequisites (Yêu cầu hệ thống)

- **Node.js** `>= 20.0.0`
- **Google Chrome** installed on Windows, macOS, or Linux (override path via `AGY_FLOW_CHROME_PATH` if non-standard)
- **FFmpeg** (`ffmpeg` and `ffprobe` available on `PATH`) for ping-pong `.mp4` compression and Ultimatte `VP9 yuva420p` alpha extraction

---

## Installation (Cài đặt 1 lệnh)

### Windows (PowerShell)
```powershell
git clone https://github.com/duongbirken2510/agy-google-flow.git
cd agy-google-flow
.\install.ps1
```

### macOS / Linux
```bash
git clone https://github.com/duongbirken2510/agy-google-flow.git
cd agy-google-flow
chmod +x install.sh && ./install.sh
```

The installer copies the plugin bundle into `~/.gemini/config/plugins/agy-google-flow/` and initializes the persistent Chrome profile directory at `~/.gemini/antigravity/plugin_data/agy-google-flow/chrome-profile`. Antigravity discovers and enables the plugin automatically.

---

## First-Time One-Click Google Flow Login (Đăng nhập 1 lần duy nhất)

1. In **any** Antigravity workspace, ask the agent:
   > *"Mở Google Flow để anh đăng nhập 1 lần vào profile cố định nhé"* (or call `flow_open_login`).
2. A genuine Google Chrome window opens at `https://flow.google.com`. Sign into your Google AI Pro / Ultra account **once** in that window.
3. Done! From now on, every agent in every new project (and across any Antigravity account switch) reuses that exact signed-in Chrome profile automatically.

> **Safety & Policy Compliance:** `agy-google-flow` **never** automates password entry on `accounts.google.com` and **never** clicks, solves, or bypasses any CAPTCHA / anti-bot challenge. All authentication happens manually once in your real Chrome window.

---

## Bundled MCP Tools (`agy-google-flow_flow`)

| Tool | Purpose |
| :--- | :--- |
| `flow_auth_status` | Passively checks if the persistent Chrome profile is signed into Google Flow and ready. |
| `flow_open_login` | Brings the persistent Chrome window to the front at `https://flow.google.com` and waits passively for one-time user login. |
| `flow_generate_image` | Generates a still image (`Nano Banana Pro`, `9:16` / `16:9` / `1:1`), supports `referenceImagePaths` for face-consistent multi-tier upgrades, and saves normalized `.jpg`/`.png`/`.webp` directly to `outputPath`. |
| `flow_generate_video` | Generates a `720p` video (`Omni 1.2 Flash` / `Veo 3.1`) with optional `startFramePath` (`Khung hình` locked-tripod mode) and optional automatic `pingpong-mp4` / `scenic-mp4` / `chroma-webm` FFmpeg encoding. |
| `flow_extract_vfx_alpha` | Runs Ultimatte per-frame 4-corner sampling & closed-form linear spill unmixing (`green-warm`, `green-cool`, `blue`) to output zero-fringe `VP9 yuva420p` `.webm` + `PNG-32` mascot sprites. |
| `flow_process_clip` | Compresses raw `8–15 MB` Flow `.mp4` videos into `400–900 KB` silent `+faststart` `yuv420p` H.264 loops. |
| `flow_match_startframe_batch` | Matches a JSON manifest of Stage-A `.jpg` stills against downloaded `.mp4`/`.zip` clips via `32×56` RGB24 pixel MSE (`0%` filename mixups) across parallel FFmpeg workers. |
| `flow_ui_step` | Self-healing DOM inspector (`snapshot`, `click`, `fill`, `upload`, `download_media`, `screenshot`) over the persistent signed-in Flow tab in case Google Labs changes UI labels. |

---

## Environment Variables (Tùy chỉnh nâng cao)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `AGY_FLOW_CHROME_PATH` | Auto-detected | Custom path to `chrome.exe` / `Google Chrome` binary. |
| `AGY_FLOW_PROFILE_DIR` | `~/.gemini/antigravity/plugin_data/agy-google-flow/chrome-profile` | Custom persistent Chrome user-data directory. |
| `AGY_FLOW_CDP_PORT` | `9422` | Local `127.0.0.1` Chrome DevTools Protocol port. |

---

## Verification & Uninstall

```bash
# Run JSON-RPC 2.0 Stdio MCP smoke test
npm run test:mcp

# Uninstall plugin (preserves your saved Chrome login profile by default)
npm run uninstall:plugin
```

---

## License

MIT © [Duong Birken](https://github.com/duongbirken2510)
