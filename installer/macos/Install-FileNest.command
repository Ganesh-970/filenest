#!/usr/bin/env bash
# FileNest Direct Installer & Launcher for macOS (v1.1.0)
set -e

APP_ROOT="$HOME/Applications/FileNest"
APP_DIR="$APP_ROOT/app"

echo "============================================"
echo "  FileNest v1.1.0 — macOS Installer"
echo "============================================"

command -v git >/dev/null || { echo "[ERROR] Git is required. Run: xcode-select --install"; exit 1; }
command -v python3 >/dev/null || { echo "[ERROR] Python 3.11+ is required. Run: brew install python"; exit 1; }
command -v node >/dev/null || { echo "[ERROR] Node.js 20+ is required. Run: brew install node"; exit 1; }

mkdir -p "$APP_ROOT"
if [ ! -d "$APP_DIR/.git" ]; then
  echo "Cloning FileNest..."
  git clone https://github.com/Ganesh-970/filenest.git "$APP_DIR"
else
  echo "Updating FileNest..."
  git -C "$APP_DIR" pull --ff-only
fi

if [ ! -d "$APP_DIR/backend/.venv" ]; then
  echo "Creating Python virtual environment..."
  python3 -m venv "$APP_DIR/backend/.venv"
fi
"$APP_DIR/backend/.venv/bin/pip" install -r "$APP_DIR/backend/requirements.txt"

echo "Installing frontend dependencies..."
(cd "$APP_DIR/frontend" && npm install)

echo "Starting FileNest..."
"$APP_DIR/backend/.venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000 --app-dir "$APP_DIR/backend" &
BACK_PID=$!
(cd "$APP_DIR/frontend" && npm run dev -- --host 127.0.0.1 --port 5173) &
FRONT_PID=$!
sleep 3
open "http://127.0.0.1:5173"
echo "FileNest is running at http://127.0.0.1:5173 (press Ctrl+C to stop)"
echo "Tip: In Safari choose File -> Add to Dock to pin FileNest as a macOS app!"
trap "kill $BACK_PID $FRONT_PID 2>/dev/null" EXIT
wait
