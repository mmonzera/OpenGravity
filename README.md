# OpenGravity — Claude Desktop × OpenCode Go

A full-featured, local-first **Claude Desktop workspace** built with **Electron + React + TypeScript + Tailwind CSS**, powered directly by **OpenCode Go** (`opencode-go/*` models) and Direct API providers, with **Parity Wave 1** capabilities, **1MCP Unified Hub**, **In-App Auto-Updater**, and **Windows + macOS** support.

---

## Features

- **OpenCode Go & Multi-Provider Engine**
  - Connects directly to `opencode` CLI (`opencode run --format json`) with session continuity and live thinking/tool-use streaming.
  - Supports Direct APIs for OpenCode Go, Anthropic (native `/v1/messages` + extended thinking), OpenAI, Google Gemini, OpenRouter, and Ollama.
- **Parity Wave 1 Capabilities**
  - **Message Controls & Branching**: Edit user prompts or retry assistant replies to create conversation branches (`‹ 1/2 ›`), AI auto-titling, and Markdown/JSON export.
  - **Long-Term Memory**: SQLite FTS5 BM25 retrieval (`global` & `project`), secret/credential filter, and 2-minute idle extraction toast (`Save` / `Skip`).
  - **Skills & Styles**: Progressive-disclosure `~/.opengravity/skills/<name>/SKILL.md` (`load_skill`) + response style presets & sample-based style generator.
  - **Web Search & Fetch**: DuckDuckGo, SearXNG, Brave, and Tavily search + Readability/Turndown `web_fetch` with SSRF guard and `[n]` citations.
  - **Thinking & Workspace Jail**: Per-chat Extended Thinking (`off` / `low` / `med` / `high`) and strict workspace path jail with approval prompts.
- **Native MCP Host & 1MCP Unified Hub**
  - Syncs with `~/.config/opencode/opencode.json` and Claude Desktop config (`%APPDATA%/Claude/claude_desktop_config.json` on Windows, `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS).
  - Includes a **1MCP Bundled Hub** tab with 1-click presets and a **Lazy MCP Router** (`mcp_search_tools` / `mcp_call_tool`) to prevent context bloat.
- **In-App Software Updates**
  - Checks GitHub Releases (`mmonzera/OpenGravity`) automatically on startup or manually via **Settings → General → Software Updates**.
  - Supports silent `electron-updater` (Windows NSIS / signed macOS), direct installer streaming (macOS `.dmg` / Windows Portable), and local `git pull` source updates.

---

## Installation

Download the latest release from [**GitHub Releases**](https://github.com/mmonzera/OpenGravity/releases):

### Windows
- `OpenGravity-<version>-Setup-x64.exe` — Windows NSIS Installer (supports automatic in-app updates)
- `OpenGravity-<version>-Portable-x64.exe` — Portable Standalone Executable

### macOS (Apple Silicon `arm64` & Intel `x64`)
- `OpenGravity-<version>-macOS-arm64.dmg` (Apple Silicon M1/M2/M3/M4)
- `OpenGravity-<version>-macOS-x64.dmg` (Intel)

> **Unsigned macOS build note:** If macOS Gatekeeper warns that the app is damaged or from an unidentified developer, drag `OpenGravity.app` to `/Applications` and run once in Terminal:
> ```bash
> xattr -cr /Applications/OpenGravity.app
> ```

---

## Development & Publishing Releases

```bash
# Install dependencies
npm install

# Run Vite + Electron in dev mode
npm run dev

# Build TypeScript + Vite + Electron production bundle
npm run build

# Build Windows installers into release/
npm run dist:win

# Build macOS DMG + ZIP (on macOS) into release/
npm run dist:mac
```

To trigger the multi-OS GitHub Actions release build (`.github/workflows/release.yml`) and publish Windows + macOS installers to GitHub Releases:

```bash
git tag v1.1.0
git push origin v1.1.0
```

---

## License

MIT
