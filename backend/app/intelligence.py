"""Temporal intelligence and feature-drift monitoring for FIN06 Intelligence X.

All calculations operate on synthetic transaction and feature records using pure
Python stdlib (no heavyweight native DLL dependencies), keeping them fast and
compatible with Windows 11 / 8 GB RAM environments.
"""

from __future__ import annotations

import math
import statistics
from collections import Counter
from datetime import datetime, timezone
from typing import Any, Iterable, Mapping


def _parse_ts(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str) and value:
        raw = value.replace("Z", "+00:00")
        try:
            dt = datetime.fromisoformat(raw)
            return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


def _get_field(record: Mapping[str, Any], *names: str) -> Any:
    for name in names:
        if name in record and record[name] is not None:
            return record[name]
    return None


def compute_temporal_profile(
    account_id: str,
    transactions: Iterable[Mapping[str, Any]],
    dormant_gap_days: float = 7.0,
) -> dict[str, Any]:
    """Compute chronological temporal intelligence for a single account."""
    inflows: list[tuple[datetime, float]] = []
    outflows: list[tuple[datetime, float]] = []
    all_events: list[tuple[datetime, float, str]] = []

    for tx in transactions:
        src = _get_field(tx, "source_account_id", "sender_id")
        dst = _get_field(tx, "target_account_id", "receiver_id")
        if src != account_id and dst != account_id:
            continue
        ts = _parse_ts(_get_field(tx, "timestamp"))
        raw_amt = _get_field(tx, "amount")
        try:
            amt = float(raw_amt)
        except (TypeError, ValueError):
            continue
        if ts is None or not math.isfinite(amt) or amt < 0:
            continue

        if dst == account_id:
            inflows.append((ts, amt))
            all_events.append((ts, amt, "inflow"))
        if src == account_id:
            outflows.append((ts, amt))
            all_events.append((ts, amt, "outflow"))

    inflows.sort(key=lambda x: x[0])
    outflows.sort(key=lambda x: x[0])
    all_events.sort(key=lambda x: x[0])

    if not all_events:
        return {
            "account_id": account_id,
            "total_transactions": 0,
            "inflow_count": 0,
            "outflow_count": 0,
            "total_inflow_amount": 0.0,
            "total_outflow_amount": 0.0,
            "inflow_outflow_ratio": 0.0,
            "velocity_per_day": 0.0,
            "active_span_days": 0.0,
            "avg_inflow_outflow_lag_minutes": None,
            "min_inflow_outflow_lag_minutes": None,
            "dormant_gaps": [],
            "daily_activity": [],
            "amount_stats": {"min": 0.0, "max": 0.0, "mean": 0.0, "median": 0.0, "std": 0.0},
            "note": "No valid transactions found for this account.",
        }

    # Active span & velocity
    span_seconds = max((all_events[-1][0] - all_events[0][0]).total_seconds(), 0.0)
    span_days = max(span_seconds / 86400.0, 1.0)
    velocity_per_day = len(all_events) / span_days

    # Inflow -> next outflow lag (minutes), without look-ahead bias
    lags_minutes: list[float] = []
    in_idx = 0
    for out_ts, _ in outflows:
        while in_idx + 1 < len(inflows) and inflows[in_idx + 1][0] <= out_ts:
            in_idx += 1
        if in_idx < len(inflows) and inflows[in_idx][0] <= out_ts:
            lag = (out_ts - inflows[in_idx][0]).total_seconds() / 60.0
            if lag >= 0:
                lags_minutes.append(round(lag, 2))

    # Dormant gaps
    dormant_gaps: list[dict[str, Any]] = []
    for i in range(1, len(all_events)):
        gap_days = (all_events[i][0] - all_events[i - 1][0]).total_seconds() / 86400.0
        if gap_days >= dormant_gap_days:
            dormant_gaps.append(
                {
                    "start": all_events[i - 1][0].isoformat(),
                    "end": all_events[i][0].isoformat(),
                    "gap_days": round(gap_days, 2),
                }
            )

    # Daily histogram
    daily_counter: Counter[str] = Counter(ev[0].date().isoformat() for ev in all_events)
    daily_activity = [
        {"date": day, "count": count} for day, count in sorted(daily_counter.items())
    ]

    # Amount stats
    amounts = [ev[1] for ev in all_events]
    mean_amt = statistics.fmean(amounts)
    std_amt = statistics.pstdev(amounts) if len(amounts) > 1 else 0.0

    total_in = sum(a for _, a in inflows)
    total_out = sum(a for _, a in outflows)
    ratio = (total_in / total_out) if total_out > 0 else (float(total_in) if total_in > 0 else 0.0)

    return {
        "account_id": account_id,
        "total_transactions": len(all_events),
        "inflow_count": len(inflows),
        "outflow_count": len(outflows),
        "total_inflow_amount": round(total_in, 2),
        "total_outflow_amount": round(total_out, 2),
        "inflow_outflow_ratio": round(ratio, 4),
        "velocity_per_day": round(velocity_per_day, 4),
        "active_span_days": round(span_days, 2),
        "avg_inflow_outflow_lag_minutes": round(statistics.fmean(lags_minutes), 2) if lags_minutes else None,
        "min_inflow_outflow_lag_minutes": round(min(lags_minutes), 2) if lags_minutes else None,
        "dormant_gaps": dormant_gaps,
        "daily_activity": daily_activity,
        "amount_stats": {
            "min": round(min(amounts), 2),
            "max": round(max(amounts), 2),
            "mean": round(mean_amt, 2),
            "median": round(statistics.median(amounts), 2),
            "std": round(std_amt, 2),
        },
        "note": "Synthetic timeline metrics are investigative context only, not proof of wrongdoing.",
    }


def compute_psi(expected: list[float], actual: list[float], bins: int = 10) -> float:
    """Compute Population Stability Index (PSI) between two numeric samples."""
    eps = 1e-6
    exp = [float(x) for x in expected if isinstance(x, (int, float)) and math.isfinite(x)]
    act = [float(x) for x in actual if isinstance(x, (int, float)) and math.isfinite(x)]
    if not exp or not act or bins < 1:
        return 0.0

    lo = min(min(exp), min(act))
    hi = max(max(exp), max(act))
    if hi <= lo:
        return 0.0

    width = (hi - lo) / bins
    exp_counts = [0] * bins
    act_counts = [0] * bins

    for val in exp:
        idx = min(int((val - lo) / width), bins - 1)
        exp_counts[idx] += 1
    for val in act:
        idx = min(int((val - lo) / width), bins - 1)
        act_counts[idx] += 1

    exp_total = len(exp)
    act_total = len(act)
    psi = 0.0
    for e_cnt, a_cnt in zip(exp_counts, act_counts):
        e_pct = max(e_cnt / exp_total, eps)
        a_pct = max(a_cnt / act_total, eps)
        psi += (a_pct - e_pct) * math.log(a_pct / e_pct)
    return round(psi, 6)


def _drift_status(psi: float) -> str:
    if psi < 0.10:
        return "stable"
    if psi < 0.25:
        return "moderate_shift"
    return "significant_shift"


def compute_drift_report(
    baseline_features: Iterable[Mapping[str, Any]],
    current_features: Iterable[Mapping[str, Any]],
    feature_names: tuple[str, ...] = ("rapid_pass", "new_acc", "cross_bank", "n_peers"),
) -> dict[str, Any]:
    """Compare baseline and current feature distributions using PSI and missing rates."""
    base_list = list(baseline_features)
    curr_list = list(current_features)
    report: dict[str, Any] = {}

    for fname in feature_names:
        base_vals = [
            float(r[fname])
            for r in base_list
            if isinstance(r.get(fname), (int, float)) and math.isfinite(r[fname])
        ]
        curr_vals = [
            float(r[fname])
            for r in curr_list
            if isinstance(r.get(fname), (int, float)) and math.isfinite(r[fname])
        ]
        missing_base = (len(base_list) - len(base_vals)) / len(base_list) if base_list else 0.0
        missing_curr = (len(curr_list) - len(curr_vals)) / len(curr_list) if curr_list else 0.0
        psi = compute_psi(base_vals, curr_vals)

        report[fname] = {
            "psi": psi,
            "status": _drift_status(psi),
            "baseline_mean": round(statistics.fmean(base_vals), 4) if base_vals else 0.0,
            "current_mean": round(statistics.fmean(curr_vals), 4) if curr_vals else 0.0,
            "baseline_missing_rate": round(missing_base, 4),
            "current_missing_rate": round(missing_curr, 4),
        }

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "baseline_count": len(base_list),
        "current_count": len(curr_list),
        "features": report,
        "disclaimer": (
            "Experimental PSI monitoring on synthetic data only. "
            "No automatic retraining occurs without human approval."
        ),
    }
