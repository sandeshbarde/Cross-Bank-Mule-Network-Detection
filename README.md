# Cross-Bank Mule Network Detection

An end-to-end financial crime intelligence platform for detecting **cross-bank money mule networks**, rapid pass-through chains, and coordinated laundering rings across multiple financial institutions—while distinguishing true mule networks from legitimate high-volume remittance hubs.

> **Simulation Disclaimer:** This platform ships with a deterministic synthetic dataset generator (`seed=42`: 699 accounts, 8,473 transactions, 39 planted mules across 8 cross-bank chains, and 4 legitimate remittance hubs). All data is simulated for demonstration and research purposes.

---

## Key Capabilities

- **Hub-Aware vs. Baseline Risk Scoring**: Computes account-level behavioral features (`rapid_pass`, `new_acc`, `cross_bank`, `n_peers`) and scores accounts with explicit reason codes (`RAPID_PASS_THROUGH`, `CROSS_BANK_FAN_OUT`, `NEW_ACCOUNT_HIGH_VELOCITY`, etc.).
- **Graph & Network Intelligence**: Interactive Cytoscape.js network visualization of cross-bank transaction flows, connected components, suspicious clusters, and shortest/all-paths tracing.
- **ML Model Evaluation**: Compares Logistic Regression, Random Forest, and HistGradientBoosting classifiers on synthetic ground-truth labels.
- **Investigation & Case Management**: End-to-end analyst workflow with case creation, status tracking, audit logging, and optional Google Gemini AI-assisted investigation summaries (with deterministic non-AI fallback).
- **Role-Based Access Control (RBAC)**: Argon2 password hashing and JWT authentication with `Administrator`, `Fraud Analyst`, and `Viewer` roles.
- **Reporting & Exports**: One-click CSV risk report and executive summary generation.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Python 3.11+, FastAPI, SQLAlchemy, SQLite (`PRAGMA foreign_keys=ON`), NetworkX, scikit-learn, Argon2 (`argon2-cffi`), PyJWT, `google-genai` (optional) |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Cytoscape.js, Axios |
| **Deployment** | Render (`render.yaml` for FastAPI backend), Vercel (`vercel.json` for Vite frontend) |

---

## Quick Start

### 1. Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
On startup, the FastAPI lifespan automatically initializes the SQLite database and seeds 699 accounts, 8,473 transactions, and an initial `hub_aware` detection run if the database is empty.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` and sign in with one of the pre-seeded demo accounts:
- **Administrator**: `admin` / `admin123`
- **Fraud Analyst**: `analyst` / `analyst123`
- **Viewer**: `viewer` / `viewer123`

---

## Documentation Index

- [INSTALLATION.md](INSTALLATION.md) — Local setup, environment variables, and troubleshooting
- [ARCHITECTURE.md](ARCHITECTURE.md) — System architecture, data flow, and component responsibilities
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — Complete REST API reference (`/api/*`)
- [DATA_DICTIONARY.md](DATA_DICTIONARY.md) — Database schema, tables, and synthetic dataset structure
- [MODEL_DOCUMENTATION.md](MODEL_DOCUMENTATION.md) — Feature engineering, scoring modes, and ML models
- [SECURITY.md](SECURITY.md) — Authentication, RBAC, and AI safety boundaries
- [DEPLOYMENT.md](DEPLOYMENT.md) — Production deployment on Render and Vercel
- [TESTING_REPORT.md](TESTING_REPORT.md) — Test suites, build verification, and known environment notes
