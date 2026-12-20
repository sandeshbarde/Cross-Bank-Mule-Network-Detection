# Repair Plan — FIN06 Cross-Bank Mule Network Detection

## Scope & Workstream Breakdown

| Workstream | Owner | Target Issues |
|------------|-------|---------------|
| Baseline capture | `@baseline` | Record environment versions, exact layout, and baseline pytest/tsc/build outputs in `reports/baseline/`. |
| Backend core | `@backend-core` | C1 (dataset generation/validation), C2 (ML engine), C4 (bounded graph traversal), C5 (SQLite FK integrity & atomic reset), C7 (FIN06 feature/scoring math), C9 (`requirements.txt`). |
| Backend API & tests | `@backend-api` | C1/C2/C3 route alignment, C6 (RBAC, CORS, optional backend-only Gemini), C8 (API response schemas), isolated temp SQLite test fixture. |
| Frontend | `@frontend` | C8 frontend/backend contract alignment, dynamic initial account ID, valid JSON POST bodies, canonical `VITE_API_URL` env var, `tsc --noEmit` & `vite build`. |
| Docs & deployment | `@docs-deploy` | C9 (`.gitignore`), C10 (`render.yaml` persistent disk & `DEPLOYMENT.md`), `.env.example`, `INSTALLATION.md`, `API_DOCUMENTATION.md`, `SECURITY.md`, `reports/`. |
| Verification | `@verifier` | Read-only verification of backend tests, FIN06 math, RBAC, graph bounds, SQLite FK integrity, frontend contracts, and build. |
