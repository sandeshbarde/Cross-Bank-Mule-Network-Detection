# Security Policy & Guidelines

## Authentication & Role-Based Access Control (RBAC)

- **Password hashing**: `argon2-cffi` (configured in `backend/app/auth.py`).
- **Tokens**: JWT signed with `JWT_SECRET_KEY` (`HS256`, default expiry `480` minutes via `JWT_EXPIRE_MINUTES`).
- **Route protection**:
  - **Public**: `GET /api/health`, `POST /api/auth/login`.
  - **Authenticated**: `GET /api/auth/me`, `GET /api/audit-logs` (and read-only dashboard/graph/risk endpoints).
  - **Fraud Analyst / Administrator**: `POST /api/transactions`, `POST /api/cases`, `PATCH /api/cases/{case_id}`.
  - **Administrator only**: `POST /api/detection/run`, `POST /api/dataset/generate`.

## Secrets Management

- Never commit `.env`, `.env.local`, or `.env.*.local` files (excluded via `.gitignore`).
- Keep `JWT_SECRET_KEY`, `GEMINI_API_KEY`, and `DATABASE_URL` strictly **backend-only**. Never prefix them with `VITE_`.
- `GEMINI_API_KEY` is optional; when unset, investigation explanations fall back to a deterministic non-AI summary.
- Generate a strong random `JWT_SECRET_KEY` in production (configured with `generateValue: true` in `render.yaml`).

## CORS & Data Integrity

- `CORSMiddleware` restricts origins via `CORS_ORIGINS` (default: `http://localhost:5173,http://127.0.0.1:5173`) instead of wildcard `*`.
- SQLite enforces `PRAGMA foreign_keys=ON`. Dataset resets delete child tables before parent tables inside a single atomic transaction with rollback on error.
- Graph traversal uses bounded, deterministic, directed, chronological DFS (`max_depth`, `max_paths`, `max_expansions`) to prevent resource exhaustion.
