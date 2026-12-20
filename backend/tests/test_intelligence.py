"""Unit tests for FIN06 Intelligence X: temporal analytics, PSI drift, scoring, rapid_pass, and bounded graph traversal.

Does not import scikit-learn so the suite runs cleanly even when OS Application Control blocks native BLAS DLLs.
"""

from datetime import datetime, timedelta, timezone

from app.features import compute_rapid_pass
from app.graph_engine import build_transaction_graph, trace_paths
from app.intelligence import compute_drift_report, compute_psi, compute_temporal_profile
from app.scoring import score_account


def test_rapid_pass_boundaries():
    base = datetime(2026, 1, 10, 12, 0, tzinfo=timezone.utc)
    # 30 minutes before outflow, 100% coverage
    assert compute_rapid_pass([(base - timedelta(minutes=30), 100.0)], [(base, 100.0)]) == 1.0
    # Exactly 6 hours before outflow
    assert compute_rapid_pass([(base - timedelta(hours=6), 100.0)], [(base, 100.0)]) == 1.0
    # Just outside 6 hours
    assert compute_rapid_pass([(base - timedelta(hours=6, seconds=1), 100.0)], [(base, 100.0)]) == 0.0
    # 79.99% coverage (below 80%)
    assert compute_rapid_pass([(base - timedelta(hours=1), 79.99)], [(base, 100.0)]) == 0.0
    # Exactly 80% coverage
    assert compute_rapid_pass([(base - timedelta(hours=1), 80.0)], [(base, 100.0)]) == 1.0
    # No outflows
    assert compute_rapid_pass([(base, 100.0)], []) == 0.0


def test_official_fin06_scoring_and_hub_adjustment():
    # (0.96, 1, 0.90) => 0.48 + 0.30 + 0.18 = 0.96
    res = score_account(
        {"account_id": "A1", "rapid_pass": 0.96, "new_acc": 1, "cross_bank": 0.90, "age_days": 10, "n_peers": 5},
        mode="baseline",
        threshold=0.70,
    )
    assert abs(res["score"] - 0.96) < 1e-6
    assert res["is_flagged"] is True

    # (0.50, 0, 0.50) => 0.25 + 0.0 + 0.10 = 0.35
    res2 = score_account(
        {"account_id": "A2", "rapid_pass": 0.50, "new_acc": 0, "cross_bank": 0.50, "age_days": 100, "n_peers": 5},
        mode="baseline",
        threshold=0.70,
    )
    assert abs(res2["score"] - 0.35) < 1e-6
    assert res2["is_flagged"] is False

    # Hub-aware adjustment applies ONLY when age_days >= 365 AND n_peers >= 30
    hub = score_account(
        {"account_id": "H1", "rapid_pass": 1.0, "new_acc": 0, "cross_bank": 1.0, "age_days": 365, "n_peers": 30},
        mode="hub_aware",
        threshold=0.70,
    )
    assert abs(hub["score"] - 0.56) < 1e-6  # (0.5 + 0.2) * 0.8 = 0.56

    non_hub = score_account(
        {"account_id": "H2", "rapid_pass": 1.0, "new_acc": 0, "cross_bank": 1.0, "age_days": 364, "n_peers": 30},
        mode="hub_aware",
        threshold=0.70,
    )
    assert abs(non_hub["score"] - 0.70) < 1e-6


def test_bounded_graph_traversal_cycles_and_disconnected():
    base = datetime(2026, 1, 1, 0, 0, tzinfo=timezone.utc)
    accounts = [
        {"id": "A", "bank_id": "B1", "account_type": "retail", "age_days": 10},
        {"id": "B", "bank_id": "B2", "account_type": "mule", "age_days": 10},
        {"id": "C", "bank_id": "B3", "account_type": "mule", "age_days": 10},
        {"id": "D", "bank_id": "B1", "account_type": "retail", "age_days": 10},
    ]
    txs = [
        {"source_account_id": "A", "target_account_id": "B", "amount": 500.0, "timestamp": base},
        {"source_account_id": "B", "target_account_id": "C", "amount": 490.0, "timestamp": base + timedelta(hours=1)},
        {"source_account_id": "C", "target_account_id": "A", "amount": 480.0, "timestamp": base + timedelta(hours=2)},
    ]
    g = build_transaction_graph(accounts, txs)
    paths = trace_paths(g, "A", target_id="C", max_depth=4, max_paths=10, max_expansions=100)
    assert ["A", "B", "C"] in paths
    # Disconnected node yields no path
    assert trace_paths(g, "A", target_id="D", max_depth=4) == []


def test_temporal_profile_and_dormant_gap():
    t0 = datetime(2026, 1, 1, 10, 0, tzinfo=timezone.utc)
    txs = [
        {"source_account_id": "EXT1", "target_account_id": "ACC1", "amount": 1000.0, "timestamp": t0},
        {"source_account_id": "ACC1", "target_account_id": "EXT2", "amount": 950.0, "timestamp": t0 + timedelta(minutes=30)},
        {"source_account_id": "EXT1", "target_account_id": "ACC1", "amount": 500.0, "timestamp": t0 + timedelta(days=10)},
    ]
    profile = compute_temporal_profile("ACC1", txs, dormant_gap_days=7.0)
    assert profile["total_transactions"] == 3
    assert profile["inflow_count"] == 2
    assert profile["outflow_count"] == 1
    assert profile["avg_inflow_outflow_lag_minutes"] == 30.0
    assert len(profile["dormant_gaps"]) == 1
    assert profile["dormant_gaps"][0]["gap_days"] >= 9.0

    empty = compute_temporal_profile("MISSING", txs)
    assert empty["total_transactions"] == 0


def test_psi_and_drift_report():
    assert compute_psi([0.1, 0.2, 0.3], [0.1, 0.2, 0.3]) == 0.0
    assert compute_psi([], [0.1, 0.2]) == 0.0
    shifted = compute_psi([0.05] * 20 + [0.1] * 20, [0.9] * 20 + [0.95] * 20)
    assert shifted > 0.25

    base = [{"rapid_pass": 0.1, "new_acc": 0, "cross_bank": 0.2, "n_peers": 5}] * 10
    curr = [{"rapid_pass": 0.9, "new_acc": 1, "cross_bank": 0.8, "n_peers": 2}] * 10
    report = compute_drift_report(base, curr)
    assert "features" in report
    assert report["features"]["rapid_pass"]["status"] == "significant_shift"
    assert report["features"]["rapid_pass"]["baseline_missing_rate"] == 0.0
