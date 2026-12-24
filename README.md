<p align="center">
  <img src="assets/filenest-logo.png" alt="FileNest Logo" width="96" />
</p>

<h1 align="center">FileNest</h1>

<p align="center">
  <strong>Everything Your Files Need. In One Place.</strong>
</p>

<p align="center">
  <a href="https://github.com/Ganesh-970/filenest/releases/latest">
    <img src="https://img.shields.io/badge/Release-v1.1.0-6366f1?style=flat-square" alt="Latest Release" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows%20.EXE%20%7C%20macOS%20%7C%20Linux%20%7C%20Android%20PWA-18181b?style=flat-square" alt="Platforms" />
</p>

FileNest is an all-in-one, privacy-first file productivity platform combining **PDF Studio**, **Image Studio**, **Document Studio**, **File Utilities**, **AI Studio**, **Batch Processing**, and a real **Workspace Dashboard** in a single modern Carbon Dark web application.

---

## Download & Install (Direct Downloads — No ZIP Needed)

Grab the latest installers straight from **[GitHub Releases](https://github.com/Ganesh-970/filenest/releases/latest)**:

| Platform | Direct Download | How to Install |
| --- | --- | --- |
| **Windows** | **[`FileNest-Setup-v1.1.0.exe`](https://github.com/Ganesh-970/filenest/releases/download/v1.1.0/FileNest-Setup-v1.1.0.exe)** | Double-click `.exe` → click **Install & Launch FileNest**. Creates a Desktop shortcut with the official app icon. |
| **macOS** | **[`Install-FileNest.command`](https://github.com/Ganesh-970/filenest/releases/download/v1.1.0/Install-FileNest.command)** | Run `chmod +x Install-FileNest.command && ./Install-FileNest.command` (or Safari → **File → Add to Dock**). |
| **Linux** | **[`Install-FileNest.sh`](https://github.com/Ganesh-970/filenest/releases/download/v1.1.0/Install-FileNest.sh)** | Run `chmod +x Install-FileNest.sh && ./Install-FileNest.sh`. |
| **Android** | **Installable PWA** *(no `.apk`)* | Open your hosted/LAN FileNest URL in Chrome → **⋮ → Install app**. |

> **Note:** Native macOS `.dmg` and signed Android `.apk` builds require macOS Xcode / Android SDK toolchains respectively and are not bundled here. The Windows `.exe` is a real native C# WinForms GUI installer/launcher compiled from [`installer/windows/FileNestSetup.cs`](installer/windows/FileNestSetup.cs).

---

## Features & Studios

### PDF Studio
- **Image to PDF** — Multi-image upload, drag-and-drop reorder, page size (`A4`, `Letter`, `Fit`), orientation, and margin controls.
- **PDF to Images** — Interactive thumbnail selector, `PNG`/`JPG` export, DPI slider (72–300), single-image or ZIP download.
- **Merge PDF** — Reorder multiple PDFs and combine them into one file.
- **Split PDF** — Split every page into separate PDFs or extract custom ranges (`1-3, 4, 5-7`).
- **Compress PDF** — Light / Balanced / Maximum profiles using PyMuPDF stream deflate + embedded image recompression. Reports real byte savings (never inflates an already-optimal file).
- **Rotate PDF** — Thumbnail previews with per-page 90° left/right rotation and rotate-all controls.
- **Reorder PDF Pages** — Drag thumbnails to rearrange or remove pages before rebuilding.
- **PDF to Word** — Extracts selectable text into editable `.docx` preserving headings, bold/italic, colors, and approximate sizes (with clear limitation notice for complex layouts / scanned PDFs).
- **Add Watermark** — Text, opacity, font size, rotation angle, color picker, placement presets (`center`, corners, `tile`), and target page ranges with live placement preview.

### Image Studio
- **JPG to PNG**, **PNG to JPG** (custom transparency background fill), **WEBP Converter**, **Image Format Converter** (`JPG`, `PNG`, `WEBP`, `BMP`, `TIFF`, `GIF`).
- **Image Compressor** — Quality slider, real byte comparison, interactive before/after split slider, and adaptive PNG palette quantization on backend Pillow mode.
- **Image Resizer** — Width/height controls, aspect-ratio lock, and HD/social presets.
- **Image Cropper** — Interactive drag-and-resize crop box with aspect ratio presets (`Free`, `1:1`, `16:9`, `4:3`, `3:2`, `9:16`).
- **Privacy Mode** — Standard image operations run locally in your browser via HTML5 Canvas by default (files never leave your device), with an optional toggle to use the backend Pillow engine.
- *Planned Engine Slots* — AI Background Removal (`rembg`/ONNX) and AI Image Upscaler (`Real-ESRGAN`) are honestly marked as requiring a configured inference engine rather than mocked.

### Document Studio
- **Word to PDF** (`.docx`), **PowerPoint to PDF** (`.pptx`), **Excel to PDF** (`.xlsx`, multi-worksheet).
  - Automatically detects **LibreOffice headless** if installed for high-fidelity Office layout rendering.
  - Falls back cleanly to built-in pure-Python renderers (`python-docx`, `python-pptx`, `openpyxl` + `ReportLab`) so conversions work immediately out of the box, clearly labeling the active engine.
- **PDF to TXT** — UTF-8 extraction with optional page headers, copy button, and `.txt` download.
- **TXT to PDF** — Upload or paste text with font size, monospace, page size, and orientation controls.
- **Markdown to PDF** — Live editor or `.md` upload supporting headings, bold/italic, inline code, fenced code blocks, lists, blockquotes, links, and GFM tables.

### AI Studio *(BYO LLM API Key)*
- **AI PDF Summarizer** — Chunks long documents and synthesizes structured JSON overviews, key takeaways, and topic cards.
- **Document Chat** — Indexes pages in an expiring temp session, ranks relevant pages, and generates grounded Q&A with page citations.
- **Topic Extractor** — Extracts headings, key definitions, organized topics, and copyable study notes.
- **AI Context Optimizer** — Inspects extracted text & estimated token counts immediately (works without an API key), then uses your configured LLM to generate compact AI-ready Markdown with side-by-side original comparison and honest retention notes.
- Supports **OpenAI** (and OpenAI-compatible endpoints like Groq/OpenRouter/Ollama via `OPENAI_BASE_URL`), **Google Gemini**, and **Anthropic Claude**.
- API keys live strictly in `backend/.env`. When unconfigured, endpoints return HTTP `503` with setup instructions — zero fake AI responses.

### Smart Features
- **Smart Upload** — Drop any file on the landing page or dashboard to detect its format and jump directly into a suggested tool with your file pre-loaded.
- **Batch Processing** — Apply one operation to up to 20 compatible files and download results individually or as a single ZIP archive.
- **Dashboard & Processing History** — Real SQLite metadata log powering live Recharts activity visualizations, bytes saved, active temp storage, and recently used tools.

---

## Project Structure

```text
filenest/
├── .env.example
├── .gitignore
├── start-dev.ps1
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py
│   │   ├── api/            # system, pdf, image, document, ai, batch routes
│   │   ├── core/           # config, security, temp storage, SQLite database
│   │   ├── schemas/        # Pydantic request/response models
│   │   ├── services/       # artifact TTL store, history, batch runner
│   │   └── processors/     # pdf/, image/, document/, ai/ engines
│   └── tests/              # pytest automated verification suite
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── components/     # Navbar, Footer, Dropzone, SmartUploadCard, ToolLayout, etc.
        ├── data/           # Tool registry, Smart Upload map, FAQs
        ├── features/       # pdf/, image/, document/, ai/ lazy-loaded workspaces
        ├── hooks/          # Theme, Toast, RecentTools, PendingFiles context
        ├── pages/          # Landing, AllTools, Dashboard, Batch, About, ToolPage
        ├── services/       # API client + browser Canvas Privacy Mode processors
        ├── types/
        └── utils/
```

---

## Quick Start

### 1. Backend Setup (Python 3.11+)
```powershell
cd backend
uv venv
uv pip install -r requirements.txt
copy .env.example .env   # Optional: add AI API keys or LIBREOFFICE_PATH
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
```
Backend API docs will be available at `http://127.0.0.1:8000/docs`.

### 2. Frontend Setup (Node.js 20+)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173`. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

### One-Click Dev Launcher (Windows)
```powershell
.\start-dev.ps1
```

---

## Optional System Dependencies

### LibreOffice Headless (High-Fidelity Office → PDF)
Without LibreOffice, FileNest uses built-in Python renderers. For exact Word/PowerPoint/Excel pagination, themes, and charts:
- **Windows:** Install from https://www.libreoffice.org (auto-detected at `C:\Program Files\LibreOffice\program\soffice.exe`, or set `LIBREOFFICE_PATH` in `backend/.env`).
- **Ubuntu/Debian:** `sudo apt install libreoffice`
- **macOS:** `brew install --cask libreoffice`

### AI Studio API Key
Set **one** provider in `backend/.env` and restart the backend:
```env
AI_PROVIDER=auto
OPENAI_API_KEY=sk-...
# Optional OpenAI-compatible endpoint (Groq, OpenRouter, Ollama, etc.)
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini

# Or Google Gemini
GEMINI_API_KEY=AIza...
GEMINI_MODEL=gemini-2.0-flash

# Or Anthropic Claude
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-3-5-haiku-latest
```

---

## Running Tests & Production Build

```powershell
# Backend tests (24 tests covering PDF, Image, Document, Batch, AI, Validation)
.\backend\.venv\Scripts\pytest.exe backend\tests -v --rootdir=backend

# Frontend TypeScript check + production bundle
npm --prefix frontend run build
```

---

## Security & Privacy Notes
- Extension allowlist + magic-byte header checks reject spoofed, corrupt, and empty files.
- Uploaded filenames are sanitized to block path traversal (`../`).
- Processing happens inside isolated temp folders deleted right after each request.
- Generated downloadable artifacts expire automatically (`FILENEST_ARTIFACT_TTL_MINUTES`, default 30m) and are served with `X-Content-Type-Options: nosniff`.
- Processing history stores **metadata only** (filename, tool, byte sizes, timestamp) — never raw document contents.
- Standard `vite` / `fastapi` CORS restricts local development origins. Configure `FILENEST_CORS_ORIGINS` before deploying behind HTTPS and a reverse proxy.
