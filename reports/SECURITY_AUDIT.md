# FIN06 Intelligence X — Security Audit

**Date:** 2026-12-19

## Implemented Controls
- **Authentication:** Argon2 password hashing (`argon2-cffi`) and JWT access tokens (`PyJWT`).
- **Authorization (RBAC):** Verified via `test_create_transaction_and_case_rbac`:
  - Public: `GET /api/health`, `POST /api/auth/login`.
  - Authenticated read-only: `GET /api/auth/me`, `GET /api/audit-logs`.
  - Analyst + Admin (`Administrator`, `Fraud Analyst`): `POST /api/transactions`, `POST /api/cases`, `PATCH /api/cases/{case_id}`.
  - Admin-only (`Administrator`): `POST /api/detection/run`, `POST /api/dataset/generate`.
- **CORS:** Explicit `CORS_ORIGINS` allowlist (wildcard `*` removed).
- **Secrets & Optional AI:** `GEMINI_API_KEY` is optional and backend-only with deterministic fallback. No secrets exposed in frontend bundles.
- **Data Privacy:** 100% synthetic data; no connection to real banks or customer accounts.
- **Database Integrity:** `PRAGMA foreign_keys=ON` enforced; atomic rollback on dataset reset.

## Remaining Risks & Recommendations
- Rotate default development JWT secret via environment variables in any hosted deployment.
- Restrict operational `GET` routes behind authentication if deploying beyond a local demo.
- Run `pip-audit` and `npm audit` in an environment with network access before any public deployment.
