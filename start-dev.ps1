# FileNest Local Development Launcher (Windows PowerShell)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $root 'backend'
$frontendDir = Join-Path $root 'frontend'
$uvicorn = Join-Path $backendDir '.venv\Scripts\uvicorn.exe'

if (-not (Test-Path $uvicorn)) {
  Write-Host 'Backend virtual environment not found. Create it with:' -ForegroundColor Yellow
  Write-Host '  cd backend; uv venv; uv pip install -r requirements.txt'
  exit 1
}

Write-Host 'Starting FileNest Backend on http://127.0.0.1:8000 ...' -ForegroundColor Cyan
Start-Process -FilePath $uvicorn -ArgumentList 'app.main:app', '--host', '127.0.0.1', '--port', '8000', '--reload' -WorkingDirectory $backendDir

Write-Host 'Starting FileNest Frontend on http://127.0.0.1:5173 ...' -ForegroundColor Cyan
Start-Process -FilePath 'npm.cmd' -ArgumentList 'run', 'dev' -WorkingDirectory $frontendDir

Write-Host 'FileNest is starting! Open http://127.0.0.1:5173 in your browser.' -ForegroundColor Green
