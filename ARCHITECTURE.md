# System Architecture

## High-Level Overview

The Cross-Bank Mule Network Detection platform is structured as a decoupled client-server application:

```
┌──────────────────────────────────────────────────────────────────┐
│                     React + Vite Frontend                        │
│  Executive Dashboard | Transactions | Network (Cytoscape.js)     │
│  Risk Analysis | Investigation Centre | Model Perf | Reports     │
└───────────────────────────────┬──────────────────────────────────┘
                                │ HTTPS / JSON (Axios + JWT)
┌───────────────────────────────▼──────────────────────────────────┐
│                      FastAPI Backend                             │
│  Auth & RBAC (Argon2 + PyJWT) | Audit Logging | Reports (CSV)    │
│  ┌─────────────┐ ┌──────────────┐ ┌────────────┐ ┌────────────┐ │
│  │ Data Gen &  │ │ Feature Eng  │ │ Hub-Aware  │ │ Graph      │ │
│  │ Validation  │ │ & Scoring    │ │ ML Engine  │ │ Engine     │ │
│  └──────┬──────┘ └──────┬───────┘ └─────┬──────┘ └─────┬──────┘ │
│         └───────────────┴───────────────┴──────────────┘         │
│                               │                                  │
│                     SQLAlchemy + SQLite                          │
│              (PRAGMA foreign_keys=ON, 8 tables)                  │
└──────────────────────────────────────────────────────────────────┘
```

---

## Backend Modules (`backend/app/`)

| Module | Responsibility |
|---|---|
| `main.py` | FastAPI application, CORS middleware, lifespan auto-seeding, and all `/api/*` route handlers |
| `database.py` | SQLite engine configuration (`PRAGMA foreign_keys=ON`), `Base`, `SessionLocal`, `init_db()`, `get_db()` |
| `models.py` | SQLAlchemy ORM models: `Bank`, `Account`, `Transaction`, `DetectionRun`, `RiskScore`, `InvestigationCase`, `AuditLog`, `ModelVersion` |
| `schemas.py` | Pydantic request/response schemas for validation and serialization |
| `data_generator.py` | Deterministic synthetic dataset generator (`generate_synthetic_data(seed=42)`), `validate_dataset()`, `persist_dataset()` |
| `features.py` | Behavioral feature extraction: `compute_rapid_pass()`, `compute_account_features()` |
| `scoring.py` | Risk categorization (`categorize_score()`), account scoring (`score_account()`), batch scoring (`score_all_accounts()`) in `baseline` or `hub_aware` mode |
| `graph_engine.py` | NetworkX transaction graph (`build_transaction_graph()`), connected components, suspicious clusters, cross-bank chains, path tracing |
| `ml_engine.py` | Supervised ML training/evaluation (`train_mule_model()`, `predict_mule_probabilities()`, `evaluate_on_seed()`, `compare_models()`) |
| `auth.py` | Argon2 password hashing, JWT issuance/verification, RBAC dependencies (`Administrator`, `Fraud Analyst`, `Viewer`) |
| `gemini_service.py` | Optional `google-genai` integration for natural-language case explanations with deterministic fallback |
| `reports.py` | CSV export (`generate_csv_report()`) and executive summary (`generate_summary_report()`) |

---

## Frontend Pages (`frontend/src/`)

1. **Login**: JWT authentication with demo credential quick-fill.
2. **Executive Dashboard**: KPIs, risk distribution, detection run summary, and recent alerts.
3. **Transaction Monitoring**: Filterable cross-bank transaction ledger.
4. **Network Intelligence**: Interactive Cytoscape.js graph of suspicious clusters and cross-bank mule chains.
5. **Risk Analysis**: Account-level risk scores, reason codes, and `baseline` vs `hub_aware` comparison.
6. **Investigation Centre**: Case management, status updates, and AI/deterministic account explanations.
7. **Model Performance**: Precision, recall, F1, ROC-AUC, and confusion matrix comparisons across ML models.
8. **Reports & Audit**: CSV/summary report downloads and immutable audit trail viewer.
