# API Documentation

Base URL (local): `http://localhost:8000/api`

## Authentication

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT token |
| `GET` | `/api/auth/me` | Authenticated | Current user profile and role |

## Dataset & Detection Operations

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| `POST` | `/api/dataset/generate` | Administrator | Generate synthetic dataset (699 accounts, 8,473 txns, 39 mules, 8 chains) and persist atomically |
| `POST` | `/api/detection/run` | Administrator | Run feature engineering, scoring, and optional ML pipeline |

## Accounts, Risk & Investigations

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| `GET` | `/api/accounts/risk` | Read | Returns `{ run_id, mode, threshold, total, items: [...] }` |
| `GET` | `/api/accounts/{id}` | Read | Returns `{ account, risk, flow_summary, cases }` |
| `GET` | `/api/accounts/{id}/explain` | Read | Narrative explanation (uses Gemini if `GEMINI_API_KEY` is set, else deterministic fallback) |
| `POST` | `/api/cases` | Fraud Analyst / Administrator | Create an investigation case |
| `PATCH` | `/api/cases/{case_id}` | Fraud Analyst / Administrator | Update an investigation case |

## Transactions & Graph Intelligence

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| `GET` | `/api/transactions` | Read | Returns `{ total, items: [{ id, source_account_id, target_account_id, amount, timestamp, tx_type, is_suspicious, chain_id }] }` |
| `POST` | `/api/transactions` | Fraud Analyst / Administrator | Record a new transaction |
| `GET` | `/api/graph/clusters` | Read | Returns `{ clusters, cross_bank_chains }` from bounded chronological DFS |

## Metrics, Reports & Audit Logs

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| `GET` | `/api/metrics` | Read | Returns `{ latest_run, model_comparison }` (`baseline`, `hub_aware`, and `ml_gradient_boosting` when available) |
| `GET` | `/api/reports/summary` | Read | Returns `{ run_id, mode, threshold, total_accounts, total_transactions, flagged_count, category_distribution, investigation_summary, audit_events_count, top_flagged_accounts, simulation_disclaimer }` |
| `GET` | `/api/audit-logs` | Authenticated | Returns `[ { id, actor, action, entity_type, entity_id, details, created_at } ]` |
