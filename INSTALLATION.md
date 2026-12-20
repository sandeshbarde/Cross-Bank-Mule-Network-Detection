# Installation Guide

## Prerequisites

- **Python**: 3.12+ (recommended)
- **Node.js**: 20+ (and `npm`)

> **Windows PowerShell note**: If `npm.ps1` is blocked by execution policy, use `npm.cmd` (or `cmd /c "npm ..."`).

## Backend Setup

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

Create a `.env` file in the project root (or set environment variables) based on [`.env.example`](.env.example).

Start the API server:

```bash
uvicorn app.main:app --reload --port 8000
```

Run backend API tests (uses an isolated temporary SQLite database):

```bash
python -m pytest tests/test_api.py -v
```

> **Note**: On Windows machines with Application Control policies enabled, importing `scikit-learn` (`_cython_blas`) inside `tests/test_core.py` may be blocked. The API handles this gracefully via `ImportError` fallback.

## Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Verify types and build for production:

```bash
npx tsc --noEmit
npm run build
```

Configure `frontend/.env` with `VITE_API_URL=http://localhost:8000/api` (see [`.env.example`](.env.example)).
