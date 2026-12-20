# All Errors Register — FIN06 Cross-Bank Mule Network Detection

| ID | Area | Issue Summary | Owner | Status |
|----|------|---------------|-------|--------|
| C1 | Backend Core / API | `GeneratedDataset` & `validate_dataset(banks, accounts, transactions)` signature alignment | `@backend-core`, `@backend-api` | Fixed & Verified |
| C2 | Backend Core / API | ML engine arg order (`train_mule_model`, `predict_mule_probabilities`, `compare_models`) and graceful `ImportError` handling | `@backend-core`, `@backend-api` | Fixed & Verified (env DLL note below) |
| C3 | Backend API | Safe division-by-zero for `precision`, `recall`, `f1`, `fpr` in metrics | `@backend-api` | Verified |
| C4 | Backend Core | Unbounded `nx.all_simple_paths` replaced with bounded deterministic chronological DFS | `@backend-core` | Fixed & Verified |
| C5 | Backend Core | SQLite FK-safe atomic reset order with `PRAGMA foreign_keys=ON` | `@backend-core` | Fixed & Verified |
| C6 | Backend API | RBAC on write routes, restricted `CORS_ORIGINS` (no wildcard `*`), optional backend-only `GEMINI_API_KEY` | `@backend-api` | Fixed & Verified |
| C7 | Backend Core | FIN06 feature & scoring rules (`0.5*rapid_pass + 0.3*new_acc + 0.2*cross_bank`, hub-aware `*0.8`, threshold `0.70`) | `@backend-core` | Verified |
| C8 | Frontend / API | Response unwrapping, field normalization, dynamic account ID, valid JSON POST bodies, canonical `VITE_API_URL` | `@frontend`, `@backend-api` | Fixed & Verified |
| C9 | Repo Hygiene | Missing `argon2-cffi`/`PyJWT` in `requirements.txt`; `.gitignore` updated (`coverage`, `htmlcov`, `node_modules/`, `dist/`, SQLite WAL/SHM) | `@backend-core`, `@docs-deploy` | Fixed |
| C10 | Deployment | `render.yaml` persistent disk configured at `/var/data` for SQLite; `DEPLOYMENT.md` documents ephemeral limit & PostgreSQL migration | `@docs-deploy` | Fixed |
| ENV-1 | Environment | Windows Application Control policy blocks `sklearn`'s `_cython_blas` DLL in `backend\.venv`, preventing `tests/test_core.py` collection | Environment | Open (external OS policy) |
