"""Feature engineering for cross-bank mule detection."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta
from typing import Any


def _ensure_dt(ts: Any) -> datetime:
    if isinstance(ts, datetime):
        return ts
    return datetime.fromisoformat(str(ts))


def compute_rapid_pass(
    inflows: list[tuple[datetime, float]],
    outflows: list[tuple[datetime, float]],
    window_hours: float = 6.0,
    coverage_threshold: float = 0.8,
) -> float:
    """Compute share of outgoing value covered (>=80%) by inflows within window_hours.

    Uses greedy FIFO allocation without double-counting incoming funds.
    """
    if not inflows or not outflows:
        return 0.0

    in_sorted = sorted((_ensure_dt(ts), float(amt)) for ts, amt in inflows if amt > 0)
    out_sorted = sorted((_ensure_dt(ts), float(amt)) for ts, amt in outflows if amt > 0)

    total_out = sum(amt for _, amt in out_sorted)
    if total_out <= 0:
        return 0.0

    remaining = [amt for _, amt in in_sorted]
    window = timedelta(hours=window_hours)
    qualifying_out = 0.0
    in_idx = 0
    n_in = len(in_sorted)

    for out_ts, out_amt in out_sorted:
        needed = out_amt
        # Advance pointer past inflows older than window (6h boundary is inclusive)
        while in_idx < n_in and in_sorted[in_idx][0] < out_ts - window:
            in_idx += 1

        takes: list[tuple[int, float]] = []
        matched = 0.0
        j = in_idx
        while j < n_in and in_sorted[j][0] <= out_ts and needed > 1e-9:
            if remaining[j] > 1e-9:
                take = min(remaining[j], needed)
                takes.append((j, take))
                needed -= take
                matched += take
            j += 1

        if matched + 1e-9 >= coverage_threshold * out_amt:
            qualifying_out += out_amt
            for idx, take in takes:
                remaining[idx] -= take

    return round(min(1.0, qualifying_out / total_out), 4)


def compute_account_features(
    accounts: list[dict[str, Any]],
    transactions: list[dict[str, Any]],
    window_hours: float = 6.0,
) -> dict[str, dict[str, Any]]:
    """Compute [rapid_pass, new_acc, cross_bank, n_peers] for every account."""
    acc_bank = {a["id"]: a["bank_id"] for a in accounts}
    inflows: dict[str, list[tuple[datetime, float]]] = defaultdict(list)
    outflows: dict[str, list[tuple[datetime, float]]] = defaultdict(list)
    peers: dict[str, set[str]] = defaultdict(set)

    for tx in transactions:
        src = tx["source_account_id"]
        dst = tx["target_account_id"]
        amt = float(tx["amount"])
        ts = _ensure_dt(tx["timestamp"])

        outflows[src].append((ts, amt))
        inflows[dst].append((ts, amt))
        if src != dst:
            peers[src].add(dst)
            peers[dst].add(src)

    features: dict[str, dict[str, Any]] = {}
    for acc in accounts:
        aid = acc["id"]
        my_bank = acc["bank_id"]
        age_days = int(acc["age_days"])

        rapid_pass = compute_rapid_pass(inflows[aid], outflows[aid], window_hours=window_hours)
        new_acc = 1.0 if age_days < 30 else 0.0

        acc_peers = peers[aid]
        n_peers = len(acc_peers)
        if n_peers > 0:
            diff_bank_peers = sum(1 for p in acc_peers if acc_bank.get(p) != my_bank)
            cross_bank = round(diff_bank_peers / n_peers, 4)
        else:
            cross_bank = 0.0

        features[aid] = {
            "account_id": aid,
            "age_days": age_days,
            "rapid_pass": rapid_pass,
            "new_acc": new_acc,
            "cross_bank": cross_bank,
            "n_peers": n_peers,
        }

    return features
