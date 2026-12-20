# FIN06 Intelligence X — Enterprise Repository Audit

**Date:** 2026-12-19  
**Workspace:** `c:\Users\sande\OneDrive\Desktop\Cross-Bank Mule Network Detection`  
**Git status:** Not a Git repository (baseline preserved under `reports/baseline/`).

## 1. Existing Functionality
- **Backend (`backend/app/`):**
  - `data_generator.py`: Deterministic synthetic dataset generator (`699` accounts: `600` retail, `40` victims, `15` merchants, `4` remittance hubs, `39` planted mules across `8` chains; `8,473` transactions). Includes `validate_dataset()` and atomic FK-safe `persist_dataset()`.
  - `features.py`: `compute_rapid_pass()` (6-hour window, 80% threshold, greedy FIFO non-double-counting allocation), `new_acc` (< 30 days), `cross_bank` (distinct counterparties), `n_peers`.
  - `scoring.py`: Official FIN06 rule-based scoring (`0.5 * rapid_pass + 0.3 * new_acc + 0.2 * cross_bank`), hub-aware adjustment (`* 0.8` when `age_days >= 365 and n_peers >= 30`), default threshold `0.70`.
  - `graph_engine.py`: Directed NetworkX graph with bounded, deterministic, chronological DFS (`find_cross_bank_chains`, `trace_paths`).
  - `ml_engine.py`: `GradientBoostingClassifier` training, inference, persistence, and `compare_models()` (with safe division-by-zero handling).
  - `auth.py`: Argon2 password hashing (`argon2-cffi`), JWT access tokens (`PyJWT`), RBAC roles (`Administrator`, `Fraud Analyst`, `Viewer`).
  - `gemini_service.py`: Optional backend-only Google Gemini API explanation wrapper with deterministic fallback.
  - `reports.py`: CSV and summary report generation.
  - `main.py`: FastAPI REST API with explicit `CORS_ORIGINS` allowlist and RBAC-protected write endpoints.
- **Frontend (`frontend/src/pages/`):**
  - `DashboardPage.tsx`, `TransactionsPage.tsx`, `NetworkPage.tsx`, `RiskAnalysisPage.tsx`, `InvestigationPage.tsx`, `ModelPerformancePage.tsx`, `ReportsPage.tsx`, `LoginPage.tsx`.
  - Canonical `VITE_API_URL` env var; all C8 response-wrapper and payload mismatches repaired.

## 2. Confirmed Errors (Previously Repaired)
- C1: `POST /api/dataset/generate` `validate_dataset()` & `GeneratedDataset` handling — **Fixed**.
- C2/C3: ML engine and `compare_models()` argument ordering & return shapes — **Fixed**.
- C4: Unbounded `nx.all_simple_paths` timeout — **Fixed** with bounded chronological DFS.
- C5: SQLite FK constraint failure on reset — **Fixed** with FK-safe atomic deletion order.
- C6: Unauthenticated write routes & wildcard CORS — **Fixed**.
- C7: `rapid_pass` double-counting & denominator — **Fixed**.
- C8: Frontend/backend contract mismatches — **Fixed**.
- C9/C10: Missing `argon2-cffi`/`PyJWT` in `requirements.txt`, `.gitignore` gaps, `render.yaml` persistent disk — **Fixed**.

## 3. Environment Blockers
- **Windows Application Control Policy:** Importing `scikit-learn` (`_cython_blas` DLL) inside `backend/.venv` is blocked by host OS Application Control policy. Rule-based detection, graph intelligence, temporal analytics, drift monitoring, and API routes are unaffected. `ml_engine.py` imports are wrapped gracefully so the API remains operational.
- **PowerShell Execution Policy:** `npm.ps1` is blocked; `cmd /c "npm ..."` works cleanly.

## 4. Missing Enterprise Capabilities Targeted in This Upgrade
1. **Temporal Intelligence Engine:** Account-level transaction velocity, inflow-to-outflow lag statistics, daily activity histogram, dormant period detection, and amount distribution stats.
2. **Model Monitoring & Drift Engine:** Population Stability Index (PSI) comparing baseline vs. current feature distributions and data quality metrics (missing/non-finite rates).
3. **Standalone Non-sklearn Core Test Suite:** Automated Pytest verification for FIN06 math, temporal analytics, graph bounds, and PSI drift without triggering the Windows Application Control DLL block on `sklearn`.
4. **Live Performance Benchmarks & Enterprise Documentation:** Actual measured timings on the 699-account / 8,473-transaction dataset and honest QA/security/model reports.
