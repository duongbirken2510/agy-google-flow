# Google Flow Persistent Session Routing (`agy-google-flow`)

Whenever the user asks to generate, animate, or post-process images, character portraits, stage backgrounds, or transparent VFX clips with **Google Flow** (`https://flow.google.com` / `Nano Banana Pro` / `Omni 1.2 Flash` / `Veo`):

1. **Always Prefer the `agy-google-flow_flow` MCP Tools Over Built-In Browser Subagents**:
   - Antigravity's built-in `browser` subagent isolates cookies per Antigravity account and loses Google Flow login state whenever the user switches accounts or workspaces.
   - Instead, call the **`agy-google-flow_flow`** MCP tools (`flow_auth_status`, `flow_open_login`, `flow_generate_image`, `flow_generate_video`, `flow_extract_vfx_alpha`, `flow_process_clip`, `flow_match_startframe_batch`, `flow_ui_step`), which share **one persistent real Google Chrome profile** at `~/.gemini/antigravity/plugin_data/agy-google-flow/chrome-profile` across every project and every Antigravity account.
2. **One-Time Sign-In & Strict Anti-Bot Compliance**:
   - First call `flow_auth_status`. If `signedIn` is `false`, call `flow_open_login` so the user signs into their Google account **once** in the visible Chrome window.
   - Never attempt to automate password entry on `accounts.google.com` and never attempt to click, solve, or bypass any `reCAPTCHA` or anti-bot verification challenge. If `CAPTCHA_CHALLENGE_DETECTED` is returned, stop immediately and ask the user to complete verification manually in the Chrome window.
3. **Two-Stage Generation & Post-Processing Discipline**:
   - Follow the `google-flow-studio` skill (`Stage A` master still with `Nano Banana Pro` + `18%` crown headroom -> `Stage B` Start-Frame locked-tripod `720p` video with `Omni 1.2 Flash` -> post-process via `flow_process_clip` or `flow_extract_vfx_alpha`). Never ship raw `8–15 MB` Flow `.mp4` files directly into web or mobile game bundles.
