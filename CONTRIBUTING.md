# Contributing to FileNest

Thank you for helping improve FileNest!

## Development Setup

### Backend (Python 3.11+)
```powershell
cd backend
uv venv
uv pip install -r requirements.txt
copy .env.example .env
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Frontend (Node.js 20+)
```powershell
cd frontend
npm ci
npm run dev
```

## Verification Before Opening a PR

Run both backend tests and frontend typecheck/build:

```powershell
.\backend\.venv\Scripts\pytest.exe backend\tests -v --rootdir=backend
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

## Commit & Pull Request Guidelines

- Follow **Conventional Commits** (`feat(scope): ...`, `fix(scope): ...`, `test(scope): ...`, `docs(scope): ...`, `ci: ...`, `refactor(scope): ...`).
- Keep commits focused and atomic, with passing tests at every commit.
- Never commit `.env` files, API keys, SQLite databases, or runtime artifacts under `backend/data/` or `backend/tmp/`.
