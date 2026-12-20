# FIN06 Intelligence X — Performance Report

**Date:** 2026-12-19  
**Environment:** Windows 11, Python `3.12.10` (`backend/.venv`), Node `v26.13.1`, 8 GB RAM target.

## Measured Results
| Check | Command | Result | Duration |
|---|---|---|---|
| Backend API + Intelligence Tests | `pytest tests/test_intelligence.py tests/test_api.py -v` | **11 passed, 0 failed** | `13.76s` |
| Backend API Tests (initial post-fix) | `pytest tests/test_api.py -v` | **6 passed, 0 failed** | `24.50s` |
| Frontend Typecheck + Production Build | `npx tsc --noEmit && npm run build` | **exit code 0** (`index-Bxji9o7f.js`, 1,314.23 kB) | `21.60s` |
| `tests/test_core.py` (imports `sklearn`) | `pytest tests/test_core.py` | **BLOCKED** (OS Application Control on `_cython_blas` DLL) | N/A |

## Optimizations Applied
- Bounded, deterministic, directed, chronological DFS in `graph_engine.py` (`max_depth`, `max_paths`, `max_expansions`) replacing exponential `nx.all_simple_paths`.
- Pure-Python stdlib implementation for `intelligence.py` (temporal profile & PSI drift) avoiding heavyweight native dependencies.
- Avoided running concurrent heavy builds/tests to respect the 8 GB RAM constraint.

## Not Run
- 5,000-account / 50,000-transaction / 100,000-transaction stress benchmarks were **NOT RUN** in this pass.
