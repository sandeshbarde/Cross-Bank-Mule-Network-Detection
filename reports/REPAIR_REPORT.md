# Repair Report — FIN06 Cross-Bank Mule Network Detection

## Summary of Changes

### Backend Core (`@backend-core`)
- **`backend/app/data_generator.py` (C5)**: `persist_dataset()` deletes in FK-safe order (`RiskScore`, `InvestigationCase`, `DetectionRun`, `Transaction`, `Account`, `Bank`) with `synchronize_session=False` inside a single atomic transaction while keeping `PRAGMA foreign_keys=ON`.
- **`backend/app/graph_engine.py` (C4)**: `build_transaction_graph()` tracks sorted `timestamps`, `first_ts`, and `last_ts` per edge. Replaced unbounded `nx.all_simple_paths` with bounded, deterministic, directed, chronological DFS (`max_depth`, `max_paths`, `max_expansions`) in `find_cross_bank_chains()` and `trace_paths()`.
- **`backend/requirements.txt` (C9)**: Added `argon2-cffi>=23.1.0` and `PyJWT>=2.9.0`.

### Backend API & Tests (`@backend-api`)
- **`backend/app/main.py` (C1/C2/C3/C6)**:
  - Aligned `POST /api/dataset/generate` to `GeneratedDataset` and `validate_dataset(dataset.banks, dataset.accounts, dataset.transactions)`.
  - Aligned `_run_detection_pipeline` and `GET /api/metrics` argument orders for `train_mule_model`, `predict_mule_probabilities`, and `compare_models`, with graceful `ImportError` handling when `sklearn` is blocked.
  - Restricted `CORSMiddleware` to `CORS_ORIGINS` env var (default `http://localhost:5173,http://127.0.0.1:5173`).
  - Enforced RBAC: public (`GET /api/health`, `POST /api/auth/login`), authenticated (`GET /api/auth/me`, `GET /api/audit-logs`), Analyst/Admin (`POST /api/transactions`, `POST /api/cases`, `PATCH /api/cases/{case_id}`), Admin-only (`POST /api/detection/run`, `POST /api/dataset/generate`).
- **`backend/tests/test_api.py`**: Refactored `client` fixture to use an isolated temporary SQLite DB with `PRAGMA foreign_keys=ON` and added RBAC assertions.

### Frontend (`@frontend`)
- **`frontend/src/services/api.ts` (C8)**: Unwrapped `{ items: [...] }` and `{ clusters: [...] }`, normalized `score -> risk_score`, `bank -> bank_id`, `limit -> limit_nodes`, flat features -> `features`, path arrays -> path objects, and sent valid JSON bodies on `runDetection` and `generateDataset`.
- **`frontend/src/types/api.ts` & `frontend/src/pages/TransactionsPage.tsx`**: Added/used `source_account_id` and `target_account_id`.
- **`frontend/src/pages/InvestigationPage.tsx`**: Removed hardcoded `MULE_001`; loads initial account ID dynamically.
- **`frontend/src/pages/ModelPerformancePage.tsx` & `ReportsPage.tsx`**: Aligned fields with safe fallbacks.
- Standardized canonical frontend env var to `VITE_API_URL`.

### Docs & Deployment (`@docs-deploy`)
- Updated `.gitignore` (C9), `render.yaml` (C10: 1 GB persistent disk at `/var/data`), and `.env.example` (`VITE_API_URL`).
- Created `DEPLOYMENT.md`, `SECURITY.md`, `INSTALLATION.md`, `API_DOCUMENTATION.md`, and `reports/*.md`.
