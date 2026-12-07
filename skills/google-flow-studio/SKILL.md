---
name: google-flow-studio
description: >-
  End-to-end workflow, persistent Chrome MCP toolkit (agy-google-flow), and FFmpeg +
  Ultimatte alpha engine for generating studio-grade AI character portraits, multi-tier
  face-consistent wardrobes, full-bleed 3D palace backgrounds, and transparent-alpha
  animated 3D VFX mascots using Google Flow (https://flow.google.com — Nano Banana Pro +
  Omni 1.2 Flash / Veo) with ONE persistent Google login across all projects and accounts.
  Activate across ANY project whenever the user asks to create images, character
  animations, stage backgrounds, or VFX with Google Flow.
---

# Google Flow AI Image, Video & Transparent VFX Studio (`agy-google-flow`)

## Overview

The **`agy-google-flow`** plugin runs a local Stdio MCP server (`agy-google-flow_flow`) attached via Chrome DevTools Protocol (`127.0.0.1:9422`) to a **single persistent real Google Chrome profile** stored at:

```text
~/.gemini/antigravity/plugin_data/agy-google-flow/chrome-profile
```

Unlike Antigravity's built-in Webview browser (which isolates cookies per Antigravity account), this persistent Chrome profile is **100% shared across every workspace, every subagent, and every Antigravity account switch**. Once the user signs into `https://flow.google.com` **once**, agents never ask the user to log in again.

---

## 1. Persistent MCP Workflow & Anti-Bot Safety Protocol

1. **Check Login Status First (`flow_auth_status`)**:
   - Call `flow_auth_status` on the `agy-google-flow_flow` MCP server.
   - If `signedIn: false`, call `flow_open_login({ waitSeconds: 120 })` to bring the persistent Chrome window to the foreground so the user signs in **once**.
2. **Protected Google Login & CAPTCHA Boundary**:
   - Never attempt to automate credentials on `accounts.google.com` or solve/click/bypass any `reCAPTCHA` / anti-bot challenge.
   - If any tool returns `CAPTCHA_CHALLENGE_DETECTED`, stop immediately and ask the user to complete the check directly in the visible Chrome window.
3. **Single-Tab Queue & Project Reuse (Built-In Rate-Limit Protection)**:
   - The MCP server automatically serializes requests through a **single-flight mutex** on **one Google Flow tab** and defaults to `reuseProject: true` so concurrent calls never trigger `reCAPTCHA Enterprise` project-spam gates.
4. **Self-Healing UI Escape Hatch (`flow_ui_step`)**:
   - If Google Labs A/B-tests a new button label or layout in Flow, call `flow_ui_step({ action: "snapshot" })` to inspect live controls/images/videos on the **same signed-in Chrome tab** and drive it via `click`, `fill`, `upload`, or `download_media` without ever opening a logged-out browser.

---

## 2. Two-Stage Character, Background & VFX Generation Standard

Never jump directly to unconstrained Text-to-Video for UI-aligned characters or chroma VFX — camera drift and face morphing ruin stage layout. Always follow the **2-Stage Lock**:

### Stage A — Master Still (`flow_generate_image` -> `Nano Banana Pro`)
1. **Call `flow_generate_image`**:
   - `aspectRatio`: `"9:16"` for vertical stages/characters (or `"1:1"` / `"9:16"` with `20%` empty margin on all 4 sides for centered VFX mascots).
   - `model`: `"Nano Banana Pro"`.
2. **18% Headroom Rule**: Always instruct *`generous 18% headroom above the tallest crown/headdress`* so crowns are never clipped.
3. **Multi-Tier Face Lock (`Cấp 0 -> Cấp 2`)**: Generate `Cấp 0`'s master `.jpg` first, then pass `referenceImagePaths: ["<abs-path-to-cap0.jpg>"]` when calling `flow_generate_image` for `Cấp 2` with *"Keep the exact same face and facial features of the attached reference portrait"*.
4. **VFX Chroma Background Selection**:
   - **Green foliage/leaves/jade present** (e.g. Royal Peony): Render on **solid cobalt blue `#0047FF`** (`keyMode: "blue"`).
   - **Gold/red/white/warm amber** (e.g. Dragon, Lion Dance, Golden Crown): Render on **solid chroma green `#00FF00`** (`keyMode: "green-warm"`).
   - **Purple/violet/sapphire** (e.g. Mystic Smoke, Blue Diamond): Render on **solid chroma green `#00FF00`** (`keyMode: "green-cool"`).

### Stage B — Locked-Tripod Motion (`flow_generate_video` -> `Omni 1.2 Flash`)
1. **Call `flow_generate_video`**:
   - Pass `startFramePath: "<abs-path-to-stage-A.jpg>"` to engage Flow's **`Khung hình`** (*Frames to Video*) mode.
   - `model`: `"Omni 1.2 Flash"` (or `"Veo 3.1 - Lite"`), `aspectRatio`: `"9:16"`.
   - `postProcess`:
     - Use `"pingpong-mp4"` (`targetHeight: 760` for portraits or `1280` for full-bleed palace stages) to auto-encode a silent `+faststart` `~500–900 KB` seamless loop in one step!
     - Use `"raw"` when generating a chroma-screen VFX `.mp4` that will immediately be fed into `flow_extract_vfx_alpha`.
2. **Locked-Tripod Prompt**: Always start with *"Static locked tripod camera, zero zoom, zero pan..."* (see tested recipes in [`./references/prompt_and_vfx_recipes.md`](./references/prompt_and_vfx_recipes.md)).

---

## 3. Post-Processing MCP Tools & CLI Scripts (`scripts/`)

Raw Google Flow `.mp4` files (`8–15 MB` each with audio tracks) must **never** be shipped raw into production apps. Use the MCP tools (or run the bundled scripts in `../../scripts/` directly):

1. **`flow_extract_vfx_alpha`** (`scripts/extract_ultimatte_alpha.mjs`):
   - Per-frame 4-corner auto background sampling + closed-form linear spill unmixing (`P = alpha * F + (1 - alpha) * BG`). Eliminates olive/sage fringes from AI tone-mapped `#00FF00` / `#0047FF` screens and outputs both a `200–450 KB` ping-pong **VP9 Alpha `.webm` (`yuva420p`)** and a crisp **`PNG-32`** mascot sprite.
2. **`flow_process_clip`** (`scripts/process_flow_clip.mjs`):
   - Compresses raw scenic or stage background `.mp4` clips into fast-loading `400–900 KB` `yuv420p` `+faststart` H.264 loops (`pingpong: true`).
3. **`flow_match_startframe_batch`** (`scripts/match_startframe_clips.mjs`):
   - Computes `32×56` RGB24 pixel MSE fingerprints between Stage-A `.jpg` stills and Frame 0 of downloaded `.mp4` / `.zip` bundles (`0%` filename mixups) across 4 parallel FFmpeg workers.

---

## References

- **Tested Prompts (Characters, Imperial Upgrades, Chroma VFX Mascots, Coronation Palace) & React Stage Integration Snippets**: Read [`./references/prompt_and_vfx_recipes.md`](./references/prompt_and_vfx_recipes.md).
