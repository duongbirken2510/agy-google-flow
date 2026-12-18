<div align="center">
  <img src="assets/logo.svg" width="88" height="88" alt="Agy Google Flow Logo" />
  <h1>Agy Google Flow</h1>
  <p><strong>Persistent Chrome Profile MCP Server, Two-Stage AI Studio &amp; Ultimatte Transparent VFX Toolkit for Google Flow on Antigravity 2.0+</strong></p>

  <p>
    <a href="https://github.com/duongbirken2510/agy-google-flow"><img src="https://img.shields.io/badge/Version-v1.0.0-2563eb" height="20" alt="Version v1.0.0" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-16a34a" height="20" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/MCP-Stdio_JSON--RPC_2.0-7c3aed" height="20" alt="MCP Stdio" />
    <img src="https://img.shields.io/badge/Antigravity-2.0%2B_%7C_CLI-0f172a" height="20" alt="Antigravity 2.0+" />
    <img src="https://img.shields.io/badge/Platform-Windows_%7C_macOS_%7C_Linux-475569" height="20" alt="Platform" />
  </p>

  <p>
    <strong>English</strong> · <a href="docs/README_VI.md">🇻🇳 Tiếng Việt</a> · <a href="INSTALL_AGENT.md">🤖 Agent Install Guide</a> · <a href="#-donate--support-the-author">☕ Donate (MBBank / PayPal)</a>
  </p>
</div>

---

## Overview

**Agy Google Flow** (`agy-google-flow`) is a native **Google Antigravity Plugin + Local Stdio MCP Server** built for creators and developers who generate studio AI images (**`🍌 Nano Banana Pro`**), locked-tripod `720p` character/stage videos (**`Omni 1.2 Flash` / `Veo 3.1`**), and zero-fringe transparent **`VP9 yuva420p` WebM + `PNG-32`** VFX assets with [**Google Flow**](https://flow.google.com).

### Why `agy-google-flow`?

By default, Antigravity's built-in Webview browser uses an **isolated cookie partition per Antigravity account**. Every time you switch Antigravity accounts for model quota—or start fresh agent sessions across workspaces—agents lose their Google Flow session and ask you to sign into `accounts.google.com` all over again.

**`agy-google-flow` fixes this permanently:**
- **Sign In Once, Reuse Forever:** Launches your genuine OS **Google Chrome** (`chrome.exe` / `Google Chrome.app` with **zero** `--enable-automation` flags) bound to **one dedicated persistent profile** at `~/.gemini/antigravity/plugin_data/agy-google-flow/chrome-profile`.
- **Works Across Every Project & Every Antigravity Account:** Because cookies live in `plugin_data/agy-google-flow/chrome-profile`, switching workspaces or rotating Antigravity accounts never logs you out of Google Flow.
- **Anti-Rate-Limit Single-Flight Queue:** Serializes concurrent agent calls onto **one reused Google Flow project tab** over Chrome DevTools Protocol (`127.0.0.1:9422`), preventing multi-tab bursts that trigger `reCAPTCHA Enterprise`.
- **Built-In FFmpeg & Ultimatte Alpha Studio:** Automatically post-processes raw `8–15 MB` Flow `.mp4` downloads into `400–900 KB` seamless ping-pong H.264 loops or zero-fringe transparent `VP9 yuva420p` `.webm` + `PNG-32` mascot sprites.

```mermaid
flowchart LR
  A["Any Workspace / Any Antigravity Account"] --> B["MCP Server: agy-google-flow_flow"]
  B -->|"CDP 127.0.0.1:9422 (Single-Flight Mutex)"| C["Real Google Chrome (Persistent Profile)"]
  C --> D["Google Flow (Nano Banana Pro + Omni 1.2 Flash / Veo)"]
  D --> E["FFmpeg & Ultimatte Closed-Form Alpha Engine"]
  E --> F["400-900KB Ping-Pong MP4 / Zero-Fringe VP9 WebM + PNG-32"]
```

---

## Quick Installation

> **Prerequisites:**
> - **Google Antigravity 2.0+** (Desktop App or `agy` CLI)
> - **Node.js `>= 20.0.0`**
> - **Google Chrome** installed on Windows, macOS, or Linux
> - **FFmpeg** (`ffmpeg` & `ffprobe` on `PATH`) for video loop compression and Ultimatte `VP9 yuva420p` alpha extraction

### Option 1: One-Prompt Agent Installation (Recommended)

Paste this prompt directly into your **Antigravity** chat window:

> Install Agy Google Flow from https://github.com/duongbirken2510/agy-google-flow . Read `INSTALL_AGENT.md` first and run `install.ps1` on Windows or `install.sh` on macOS/Linux. Do not modify `~/.gemini/config/config.json`.

### Option 2: Command-Line Installation

**Windows (PowerShell):**
```powershell
git clone https://github.com/duongbirken2510/agy-google-flow.git
cd agy-google-flow
.\install.ps1
```

**macOS / Linux:**
```bash
git clone https://github.com/duongbirken2510/agy-google-flow.git
cd agy-google-flow
chmod +x install.sh && ./install.sh
```

Antigravity automatically discovers `~/.gemini/config/plugins/agy-google-flow/` and enables the MCP server, routing rule, and skill immediately.

---

## First-Time One-Click Google Flow Sign-In

1. In **any** Antigravity workspace, tell the agent:
   > *"Open Google Flow login in the persistent Chrome profile"* (calls `flow_open_login`).
2. A genuine Google Chrome window opens at `https://flow.google.com`. Sign into your Google AI Pro / Ultra account **once** in that window.
3. Done! Every future project, subagent, and Antigravity account on your machine will share that authenticated Google Flow session automatically.

> **100% Security & Anti-Bot Policy Compliance:** `agy-google-flow` **never** automates password entry on `accounts.google.com`, **never** reads OS Keychain credentials, and **never** clicks, solves, or bypasses any CAPTCHA / anti-bot verification gate.

---

## MCP Tools Reference

Server namespace: **`agy-google-flow_flow`**

| Tool Name | Description |
| :--- | :--- |
| `flow_auth_status` | Passively checks whether the persistent Chrome profile is signed into Google Flow and ready. |
| `flow_open_login` | Brings the persistent Chrome window to the front at `https://flow.google.com` and waits passively for one-time manual login. |
| `flow_generate_image` | Generates a studio still (`Nano Banana Pro`, `9:16` / `16:9` / `1:1`), supports `referenceImagePaths` for face-consistent multi-tier wardrobes, and writes normalized `.jpg` / `.png` / `.webp` to `outputPath`. |
| `flow_generate_video` | Generates a `720p` video (`Omni 1.2 Flash` / `Veo 3.1`) with optional `startFramePath` (`Khung hình` locked-tripod mode) and automatic `pingpong-mp4` / `scenic-mp4` / `chroma-webm` FFmpeg encoding. |
| `flow_extract_vfx_alpha` | Runs Ultimatte per-frame 4-corner background sampling & closed-form linear spill unmixing (`P = alpha * F + (1 - alpha) * BG` across `green-warm`, `green-cool`, `blue`) to output zero-fringe `VP9 yuva420p` `.webm` + `PNG-32` sprites. |
| `flow_process_clip` | Compresses raw `8–15 MB` Flow `.mp4` downloads into lightweight `400–900 KB` silent `+faststart` `yuv420p` H.264 loops. |
| `flow_match_startframe_batch` | Batch-matches Stage-A `.jpg` stills against downloaded `.mp4` / `.zip` bundles via `32×56` RGB24 pixel MSE (`0%` filename mixups) across 4 parallel FFmpeg workers. |
| `flow_ui_step` | Self-healing DOM inspector (`snapshot`, `navigate`, `click`, `fill`, `upload`, `download_media`, `screenshot`) over the persistent signed-in Flow tab when Google Labs A/B-tests UI labels. |

---

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `AGY_FLOW_CHROME_PATH` | Auto-detected | Custom path to `chrome.exe` / `Google Chrome` executable. |
| `AGY_FLOW_PROFILE_DIR` | `~/.gemini/antigravity/plugin_data/agy-google-flow/chrome-profile` | Custom persistent Chrome user-data directory. |
| `AGY_FLOW_CDP_PORT` | `9422` | Local `127.0.0.1` Chrome DevTools Protocol port. |

---

## 👨‍💻 Author & Contact — Dương Birken (*Lê Thái Bình Dương*)

| 🇻🇳 Lời nhắn từ Tác giả | 🇬🇧 Note from the Author |
| :--- | :--- |
| **Agy Google Flow** được phát triển và chia sẻ mã nguồn mở miễn phí bởi **Dương Birken** (*Lê Thái Bình Dương*) nhằm giúp cộng đồng sử dụng Google Antigravity tạo ảnh, video nhân vật và hiệu ứng VFX với Google Flow xuyên suốt mọi dự án mà chỉ cần đăng nhập 1 lần duy nhất.<br><br>Nếu plugin này giúp anh em tiết kiệm thời gian, hãy tặng repo một ngôi sao (**⭐ Star**) trên GitHub hoặc kết nối với mình qua các kênh bên dưới nhé! | **Agy Google Flow** is crafted and open-sourced for free by **Dương Birken** (*Lê Thái Bình Dương*) to help the Google Antigravity community generate AI portraits, locked-tripod videos, and transparent VFX with Google Flow across every workspace without repeated logins.<br><br>If this plugin saves you time, please consider giving it a **⭐ Star** on GitHub or connecting with me below! |

<p align="center">
  <a href="https://duongbirken.deta.vn" target="_blank"><img src="https://img.shields.io/badge/Website-duongbirken.deta.vn-2563eb?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Website" /></a>
  <a href="https://github.com/duongbirken2510" target="_blank"><img src="https://img.shields.io/badge/GitHub-duongbirken2510-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub" /></a>
  <a href="https://www.facebook.com/duongbirken" target="_blank"><img src="https://img.shields.io/badge/Facebook-Dương_Birken-1877F2?style=for-the-badge&logo=facebook&logoColor=white" alt="Facebook" /></a>
  <a href="https://www.linkedin.com/in/duongbirken" target="_blank"><img src="https://img.shields.io/badge/LinkedIn-duongbirken-0077B5?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>
  <a href="https://x.com/duongbirken" target="_blank"><img src="https://img.shields.io/badge/X-@duongbirken-000000?style=for-the-badge&logo=x&logoColor=white" alt="X" /></a>
  <a href="https://www.tiktok.com/@duongbirken" target="_blank"><img src="https://img.shields.io/badge/TikTok-@duongbirken-000000?style=for-the-badge&logo=tiktok&logoColor=white" alt="TikTok" /></a>
  <a href="https://zalo.me/0931159428" target="_blank"><img src="https://img.shields.io/badge/Zalo-0931.159.428-0068FF?style=for-the-badge&logo=zalo&logoColor=white" alt="Zalo" /></a>
</p>

---

## ☕ Donate & Support the Author

If **`agy-google-flow`** accelerates your daily creative & agentic workflows, you can buy **Dương Birken** a coffee to fuel ongoing open-source Antigravity plugins and AI tools! Every contribution is deeply appreciated. 🙏

*(Nếu plugin hữu ích cho công việc của bạn, bạn có thể mời Dương một ly cà phê qua mã **VietQR MBBank** hoặc **PayPal** bên dưới để tiếp thêm năng lượng duy trì các dự án mã nguồn mở cho cộng đồng nhé!)*

<div align="center">
<table>
  <thead>
    <tr>
      <th align="center" width="360">🇻🇳 Vietnam Banking (VietQR — MBBank)</th>
      <th align="center" width="360">🌍 International (PayPal · Apple Pay · Card)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center">
        <br />
        <img src="assets/donate-mbbank-qr.png" width="220" alt="VietQR MBBank 537888686 - LE THAI BINH DUONG" />
        <br /><br />
        <strong>Ngân hàng / Bank:</strong> <code>MBBank</code> (Quân Đội)<br />
        <strong>Số tài khoản / Account No:</strong> <code>537888686</code><br />
        <strong>Chủ tài khoản / Holder:</strong> <code>LE THAI BINH DUONG</code><br />
        <strong>Nội dung / Memo:</strong> <code>DONATE AGY FLOW</code>
        <br /><br />
      </td>
      <td align="center">
        <br />
        <a href="https://www.paypal.com/ncp/payment/8LQLMDKZAMULA" target="_blank">
          <img src="assets/donate-paypal-qr.png" width="200" alt="PayPal Donate QR - Duong Birken" />
        </a>
        <br /><br />
        <a href="https://www.paypal.com/ncp/payment/8LQLMDKZAMULA" target="_blank">
          <img src="https://img.shields.io/badge/Donate_via_PayPal-003087?style=for-the-badge&logo=paypal&logoColor=white" alt="Donate via PayPal" />
        </a>
        <br /><br />
        <strong>PayPal / Apple Pay / Visa / Mastercard:</strong><br />
        <a href="https://www.paypal.com/ncp/payment/8LQLMDKZAMULA"><code>paypal.com/ncp/payment/8LQLMDKZAMULA</code></a>
        <br /><br />
      </td>
    </tr>
  </tbody>
</table>
</div>

---

## License

Released under the [MIT License](LICENSE) © 2026 [**Dương Birken**](https://duongbirken.deta.vn) ([`duongbirken2510`](https://github.com/duongbirken2510)).
[![M8ven Score](https://m8ven.ai/badge/mcp/duongbirken2510-agy-google-flow-a2xqjx?v=5c61ae2caf9afae00846edcb5144ac79)](https://m8ven.ai/mcp/duongbirken2510-agy-google-flow-a2xqjx?s=readme)
