<p align="center">
  <img src="assets/filenest-logo.png" alt="FileNest" width="76" />
</p>

<h1 align="center">FileNest</h1>

<p align="center">
  Everything your files need. In one privacy-first workspace.
</p>

<p align="center">
  <a href="https://github.com/Ganesh-970/filenest/actions/workflows/ci.yml">
    <img src="https://github.com/Ganesh-970/filenest/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
  </a>
  <a href="https://github.com/Ganesh-970/filenest/releases/latest">
    <img src="https://img.shields.io/badge/release-v1.1.0-6366f1?style=flat-square&labelColor=09090b" alt="Release v1.1.0" />
  </a>
  <img src="https://img.shields.io/badge/stack-FastAPI%20%C2%B7%20React%20%C2%B7%20Vite-18181b?style=flat-square&labelColor=09090b" alt="Stack" />
  <img src="https://img.shields.io/badge/platform-Win%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20PWA-18181b?style=flat-square&labelColor=09090b" alt="Platforms" />
</p>

<p align="center">
  <img src="assets/demo.gif" alt="FileNest 20-second demo" width="780" />
</p>

<p align="center">
  <sub>20-second overview &nbsp;·&nbsp; <a href="assets/demo.mp4">Watch HD MP4</a> &nbsp;·&nbsp; <a href="https://github.com/Ganesh-970/filenest/releases/latest">Download Latest Release</a></sub>
</p>

---

## Overview

FileNest unifies **PDF Studio**, **Image Studio**, **Document Studio**, **File Utilities**, **AI Studio**, and **Batch Processing** inside a single Carbon Dark workspace. Files are validated by extension and magic bytes, processed in isolated temporary directories, and never stored as raw contents in history.

---

## Install

Download directly from **[Releases](https://github.com/Ganesh-970/filenest/releases/latest)**:

| Platform | Asset | Setup |
| :--- | :--- | :--- |
| **Windows** | [`FileNest-Setup-v1.1.0.exe`](https://github.com/Ganesh-970/filenest/releases/download/v1.1.0/FileNest-Setup-v1.1.0.exe) | Double-click and choose **Install & Launch FileNest**. |
| **macOS** | [`Install-FileNest.command`](https://github.com/Ganesh-970/filenest/releases/download/v1.1.0/Install-FileNest.command) | `chmod +x Install-FileNest.command && ./Install-FileNest.command` |
| **Linux** | [`Install-FileNest.sh`](https://github.com/Ganesh-970/filenest/releases/download/v1.1.0/Install-FileNest.sh) | `chmod +x Install-FileNest.sh && ./Install-FileNest.sh` |
| **Android** | Installable PWA | Open your hosted URL in Chrome → **Install app**. |

---

## Studios

| Studio | Highlights |
| :--- | :--- |
| **PDF Studio** | Image → PDF · PDF → Images · Merge · Split · Compress · Rotate · Reorder · PDF → Word · Watermark · Protect / Unlock |
| **Image Studio** | JPG / PNG / WEBP / BMP / TIFF / GIF conversion · Compress · Resize · Crop · SVG export · Local Canvas **Privacy Mode** |
| **Document Studio** | Word, PowerPoint & Excel → PDF (LibreOffice headless with built-in Python fallback) · PDF ↔ TXT · Markdown → PDF |
| **AI Studio** *(BYO Key)* | PDF Summarizer · Grounded Document Chat · Topic Extractor · Context Optimizer (OpenAI, Gemini, Anthropic) |
| **Utilities & Batch** | ZIP create / extract · Base64 · Data conversion · Smart Upload auto-routing · Batch up to **20 files** → ZIP |

---

## Quick Start

### One-Click (Windows)
```powershell
.\start-dev.ps1
```

### Manual Setup

```powershell
# Backend (Python 3.11+)
cd backend
uv venv
uv pip install -r requirements.txt
copy .env.example .env
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
```

```powershell
# Frontend (Node.js 20+)
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173` — Vite proxies `/api/*` to the FastAPI backend at `http://127.0.0.1:8000/docs`.

---

## Configuration

<details>
<summary><strong>AI Studio API Keys & Optional LibreOffice</strong></summary>

<br />

Set one provider in `backend/.env` and restart the backend (endpoints return HTTP `503` without fake responses when unconfigured):

```env
AI_PROVIDER=auto
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini

# Or Google Gemini
GEMINI_API_KEY=AIza...
GEMINI_MODEL=gemini-2.0-flash

# Or Anthropic Claude
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-3-5-haiku-latest
```

For exact Office layout fidelity, install **LibreOffice** (`LIBREOFFICE_PATH` optional; auto-detected on Windows at `C:\Program Files\LibreOffice\program\soffice.exe`).

</details>

---

## Project Layout

```text
filenest/
├── assets/          # Brand logo & 20s demo media
├── backend/         # FastAPI API, processors (pdf/image/document/ai/utilities), tests
├── frontend/        # React + TypeScript + Vite + Tailwind Carbon Dark UI
├── installer/       # Windows C# installer, macOS & Linux setup scripts
└── start-dev.ps1    # Windows one-click dev launcher
```

## Verification

```powershell
# Backend test suite
.\backend\.venv\Scripts\pytest.exe backend\tests -v --rootdir=backend

# Production frontend build
npm --prefix frontend run build
```

---

## Security & Privacy

- Allowlist + **magic-byte** verification blocks spoofed or corrupt uploads.
- Sanitized filenames prevent path traversal; isolated temp directories are purged after each request.
- Downloadable artifacts auto-expire (`FILENEST_ARTIFACT_TTL_MINUTES`, default `30m`) with `X-Content-Type-Options: nosniff`.
- SQLite dashboard history stores **metadata only** — never document contents.
- See [SECURITY.md](SECURITY.md), [Security Limitations](docs/SECURITY_LIMITATIONS.md), [ADR-001](docs/adr/001-local-first-validation-and-ephemeral-isolation.md), [CONTRIBUTING.md](CONTRIBUTING.md), and [LICENSE](LICENSE).
