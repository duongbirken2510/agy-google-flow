# Agent Installation Guide (`agy-google-flow`)

Follow these exact steps when a user asks an Antigravity agent to install or update **Agy Google Flow**:

1. **Clone into a temporary directory** (or pull latest if already cloned):
   - **Windows (PowerShell):**
     ```powershell
     $tmp = Join-Path $env:TEMP "agy-google-flow-install"
     if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
     git clone --depth 1 https://github.com/duongbirken2510/agy-google-flow.git $tmp
     powershell -NoProfile -ExecutionPolicy Bypass -File "$tmp\install.ps1"
     Remove-Item -Recurse -Force $tmp
     ```
   - **macOS / Linux:**
     ```bash
     tmp="$(mktemp -d)"
     git clone --depth 1 https://github.com/duongbirken2510/agy-google-flow.git "$tmp"
     sh "$tmp/install.sh"
     rm -rf "$tmp"
     ```
2. **Guardrails**:
   - **NEVER** modify `~/.gemini/config/config.json` manually or call restricted Language Server mutation RPCs (`JetboxWriteState`, `InstallCustomization`, `DeletePlugin`).
   - Antigravity automatically discovers `~/.gemini/config/plugins/agy-google-flow/` enabled by default.
   - If `$ANTIGRAVITY_LS_ADDRESS` and `$ANTIGRAVITY_CSRF_TOKEN` are present in your shell environment, you may trigger a live MCP refresh for `agy-google-flow_flow` via `RefreshMcpServers`, then verify with `node scripts/smoke-test-mcp.mjs --installed`.
3. **Hand Back to User**:
   - Share the plugin management link `[Agy Google Flow](customization://agy-google-flow)` (never `plugin://`).
   - Remind the user they only need to sign into Google Flow **once** via `flow_open_login`.
