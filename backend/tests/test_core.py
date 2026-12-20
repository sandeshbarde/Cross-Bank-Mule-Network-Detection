"""Core unit and integration tests for backend modules."""

from datetime import datetime, timedelta, timezone
from sqlalchemy import inspect

from app.database import create_db_engine, init_db
from app.data_generator import generate_synthetic_data, persist_dataset
from app.features import compute_account_features, compute_rapid_pass
from app.graph_engine import (
    build_transaction_graph,
    find_cross_bank_chains,
    find_suspicious_clusters,
    get_account_flow_summary,
    get_connected_components,
    trace_paths,
)
from app.ml_engine import (
    compare_models,
    evaluate_on_seed,
    predict_mule_probabilities,
    train_mule_model,
)
from app.scoring import categorize_score, score_all_accounts
from sqlalchemy.orm import sessionmaker


def test_database_tables_created(tmp_path):
    db_file = tmp_path / "test.db"
    engine = create_db_engine(f"sqlite:///{db_file}")
    init_db(engine)
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    expected = {
        "banks",
        "accounts",
        "transactions",
        "detection_runs",
        "risk_scores",
        "investigation_cases",
        "audit_logs",
        "model_versions",
    }
    assert expected.issubset(tables)


def test_synthetic_data_determinism_and_counts(tmp_path):
    ds1 = generate_synthetic_data(seed=42)
    ds2 = generate_synthetic_data(seed=42)
    assert ds1.validation["valid"] is True
    assert len(ds1.accounts) == 699
    assert len(ds1.transactions) == 8473
    assert ds1.accounts == ds2.accounts
    assert ds1.transactions == ds2.transactions

    # Persist to SQLite
    db_file = tmp_path / "persist.db"
    engine = create_db_engine(f"sqlite:///{db_file}")
    init_db(engine)
    Session = sessionmaker(bind=engine)
    with Session() as db:
        res = persist_dataset(db, ds1)
        assert res["valid"] is True


def test_rapid_pass_no_double_counting():
    t0 = datetime(2026, 1, 1, 10, 0, tzinfo=timezone.utc)
    # Single $1000 inflow, two $1000 outflows within 6h -> matched inflow cannot exceed $1000
    inflows = [(t0, 1000.0)]
    outflows = [(t0 + timedelta(hours=1), 1000.0), (t0 + timedelta(hours=2), 1000.0)]
    rp = compute_rapid_pass(inflows, outflows, window_hours=6.0)
    assert rp == 1.0


def test_scoring_baseline_vs_hub_aware():
    ds = generate_synthetic_data(seed=42)
    feats = compute_account_features(ds.accounts, ds.transactions)
    baseline = {r["account_id"]: r for r in score_all_accounts(feats, mode="baseline")}
    hub_aware = {r["account_id"]: r for r in score_all_accounts(feats, mode="hub_aware")}

    # Hubs should be damped in hub_aware mode
    hubs = [a["id"] for a in ds.accounts if a["account_type"] == "remittance_hub"]
    assert len(hubs) == 4
    for hid in hubs:
        assert hub_aware[hid]["score"] <= baseline[hid]["score"]

    # Categories
    assert categorize_score(0.10) == "Low"
    assert categorize_score(0.35) == "Medium"
    assert categorize_score(0.55) == "High"
    assert categorize_score(0.75) == "Critical"


def test_graph_engine_clusters_and_paths():
    ds = generate_synthetic_data(seed=42)
    feats = compute_account_features(ds.accounts, ds.transactions)
    scores = {r["account_id"]: r["score"] for r in score_all_accounts(feats, mode="hub_aware")}
    G = build_transaction_graph(ds.accounts, ds.transactions)

    comps = get_connected_components(G)
    assert len(comps) >= 1

    clusters = find_suspicious_clusters(G, scores, min_score=0.50)
    assert len(clusters) >= 1

    chains = find_cross_bank_chains(G, scores, min_score=0.50, min_length=2)
    assert len(chains) >= 1

    head_mule = next(a["id"] for a in ds.accounts if a["is_mule"] and a["hop_index"] == 0)
    paths = trace_paths(G, head_mule, max_depth=6)
    assert len(paths) >= 1

    summary = get_account_flow_summary(G, head_mule)
    assert summary["inbound_count"] >= 3
    assert summary["outbound_count"] >= 1


def test_ml_engine_train_eval_compare(tmp_path):
    ds = generate_synthetic_data(seed=42)
    feats = compute_account_features(ds.accounts, ds.transactions)
    model_file = tmp_path / "gb.joblib"

    train_res = train_mule_model(ds.accounts, feats, seed=42, model_path=model_file)
    assert model_file.exists()
    assert train_res["metrics"]["roc_auc"] is not None
    assert train_res["metrics"]["f1"] >= 0.80

    preds = predict_mule_probabilities(ds.accounts, feats, model_path=model_file)
    assert len(preds) == len(ds.accounts)

    eval_res = evaluate_on_seed(eval_seed=99, model_path=model_file)
    assert eval_res["metrics"]["f1"] >= 0.80

    comp = compare_models(ds.accounts, feats, model_path=model_file)
    assert "baseline" in comp
    assert "hub_aware" in comp
    assert "ml_gradient_boosting" in comp
