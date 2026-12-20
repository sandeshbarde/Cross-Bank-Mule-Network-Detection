# FIN06 Intelligence X — Model Evaluation Report

**Date:** 2026-12-19

## Official Rule-Based Models (Verified)
- **Baseline formula:** `risk = 0.5 * rapid_pass + 0.3 * new_acc + 0.2 * cross_bank`
- **Hub-aware adjustment:** If `age_days >= 365 AND n_peers >= 30`, multiply baseline score by `0.8`.
- **Default threshold:** `0.70`.
- **`rapid_pass` definition:** Share of outgoing transaction value covered (`>= 80%`) by inflows within an inclusive 6-hour window, allocated via greedy FIFO without double-counting.
- Verified by `backend/tests/test_intelligence.py` (`test_rapid_pass_boundaries`, `test_official_fin06_scoring_and_hub_adjustment`).

## GradientBoostingClassifier (Experimental)
- Implemented in `backend/app/ml_engine.py` with safe `ImportError` handling.
- **Live execution status on this host:** **BLOCKED** — Windows Application Control policy blocks `scikit-learn`'s `_cython_blas` native DLL inside `backend/.venv`.
- No synthetic ML accuracy/AUC/F1 metrics are fabricated here.

## Disclaimer
All evaluations use synthetic data (`699` accounts, `8,473` transactions). Synthetic-data performance does not constitute real-world banking validation. Flags are investigative signals for human review only.
