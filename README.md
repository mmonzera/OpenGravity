# OpenGravity — Claude Desktop × OpenCode Go

A full-featured **Claude Desktop clone** built with **Electron + React + TypeScript + Tailwind CSS**, powered directly by **OpenCode Go** (`opencode-go/*` models), with a built-in **Agentic Harness**, **Native MCP Host**, **Split-View Live Artifacts**, **Projects & Knowledge Base**, and a global **Quick Launcher (`Alt+Space`)**.

---

## Features

- **OpenCode Go Engine Integration**
  - Connects directly to `opencode` CLI (`opencode run --format json --thinking --model opencode-go/...`) with session continuity (`--session`) and live thinking/tool-use streaming.
  - Auto-discovers installed `opencode-go/*` models (`gemini-4-argon`, `claude-haiku-5-5`, `gpt-6-luna`, `deepseek-v4-pro`, `kimi-k3.1-pro`, `qwen4-max`, `grok-4.7`, etc.) and supports direct API keys for OpenCode Go, Anthropic, OpenAI, Google Gemini, OpenRouter, and Ollama.
- **Live Split-View Artifacts Panel**
  - Renders `<antArtifact>` and fenced blocks live in a resizable side-by-side preview drawer: **HTML + Tailwind**, **React / JSX**, **SVG**, **Mermaid Diagrams**, **Markdown**, and syntax-highlighted **Code** with version switching (`v1`, `v2`, ...), Copy, and Save to Disk.
- **Agentic Harness & Permission Gate**
  - Built-in workspace tools (`execute_command`, `read_file`, `write_file`, `edit_file`, `list_directory`, `search_files`, `capture_screen`).
  - Three modes: **Chat**, **Harness (Ask Permission)** with interactive **Approve / Always Allow / Deny** cards, and **Auto**.
- **Native MCP (Model Context Protocol) Host**
  - Automatically syncs and loads stdio MCP servers from `~/.config/opencode/opencode.json` and `%APPDATA%/Claude/claude_desktop_config.json`.
  - Connect/disconnect servers, inspect discovered tools, test-run tools from the UI, and add new MCP servers directly to `opencode.json`.
- **Projects & Knowledge Base**
  - Group conversations by project, bind a local workspace folder for the Harness, define custom system instructions, and attach Knowledge Base files.
- **Global Spotlight Quick Launcher (`Alt+Space` / `Ctrl+Shift+Space`)**
  - Floating always-on-top prompt bar with instant screenshot capture and one-click transfer into the main workspace.

---

## Installation (Windows)

Download the latest installer or portable executable from [**GitHub Releases**](https://github.com/mmonzera/OpenGravity/releases):
- `OpenGravity-1.0.0-nsis-x64.exe` — Windows NSIS Installer
- `OpenGravity-1.0.0-portable-x64.exe` — Portable Standalone Executable

---

## Development

```bash
# Install dependencies
npm install

# Run Vite + Electron in dev mode
npm run dev

# Build TypeScript + Vite + Electron production bundle
npm run build

# Build Windows NSIS Setup & Portable .exe into release/
npm run dist
```

---

## License

MIT
