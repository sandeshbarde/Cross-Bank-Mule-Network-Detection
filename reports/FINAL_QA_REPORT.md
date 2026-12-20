# Final QA Report — FIN06 Cross-Bank Mule Network Detection

## Verification Results (Read-Only, `@verifier`)

| Check | Command / Scope | Result |
|-------|-----------------|--------|
| Backend API tests | `cd backend && .venv\Scripts\python.exe -m pytest tests/test_api.py -v` | **6 passed in 24.50s** (`test_health_and_seeded_data`, `test_auth_login_and_me`, `test_accounts_risk_and_explain`, `test_graph_endpoints`, `test_dashboard_metrics_and_reports`, `test_create_transaction_and_case_rbac`) |
| Backend core tests | `backend/tests/test_core.py` in `backend\.venv` | **Blocked by environment**: Windows Application Control policy blocks `sklearn`'s `_cython_blas` DLL (`ImportError`). |
| Dataset generation | `POST /api/dataset/generate` (verified by `@backend-api`) | `accounts_count == 699`, `transactions_count == 8473`, `validation.valid is True` |
| FIN06 scoring rules | `backend/app/scoring.py` | Verified: `0.5 * rapid_pass + 0.3 * new_acc + 0.2 * cross_bank`, `hub_aware` `* 0.8` when `age_days >= 365 and n_peers >= 30`, default threshold `0.70`, bands `Low < 0.30 < Medium < 0.50 < High < 0.70 <= Critical` |
| Graph traversal | `backend/app/graph_engine.py` | Verified: bounded, deterministic, directed, chronological DFS (`max_depth`, `max_paths`, `max_expansions`) |
| SQLite FK integrity | `backend/app/data_generator.py` | Verified: atomic FK-safe reset order with `PRAGMA foreign_keys=ON` |
| RBAC & secrets | `backend/app/main.py`, `backend/app/gemini_service.py` | Verified: unauth 401, Viewer 403, Analyst allowed on transactions/cases & 403 on admin routes, Admin allowed on detection/dataset generation; `GEMINI_API_KEY` optional & backend-only with deterministic fallback |
| Frontend typecheck & build | `cd frontend && npx tsc --noEmit && npm run build` | **Exit code 0** (`tsc` clean; Vite built `dist/assets/index-Bxji9o7f.js`, 1,314.23 kB in 21.60s; chunk size warning only) |
| Env var alignment | `.env.example`, `DEPLOYMENT.md`, `INSTALLATION.md`, `frontend/src/services/api.ts` | Canonical `VITE_API_URL` |

## Remaining Known Limitations

1. **Windows Application Control (`ENV-1`)**: `backend/tests/test_core.py` could not be collected in `backend\.venv` because the host OS blocks `sklearn`'s `_cython_blas` DLL. Run `tests/test_core.py` on a host without that Application Control restriction (or Linux/CI).
2. **Render SQLite disk**: Persistent disk in `render.yaml` requires a paid single-instance plan; migrate to managed PostgreSQL for free tier or multi-instance scaling (documented in `DEPLOYMENT.md`).
