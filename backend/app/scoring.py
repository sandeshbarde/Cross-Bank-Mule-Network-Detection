"""Rule-based baseline and hub-aware risk scoring engine."""

from __future__ import annotations

from typing import Any


def categorize_score(score: float) -> str:
    """Map numeric risk score in [0, 1] to risk category."""
    if score < 0.30:
        return "Low"
    if score < 0.50:
        return "Medium"
    if score < 0.70:
        return "High"
    return "Critical"


def score_account(
    feat: dict[str, Any],
    mode: str = "hub_aware",
    threshold: float = 0.70,
) -> dict[str, Any]:
    """Score a single account using baseline or hub-aware rules."""
    rapid_pass = float(feat["rapid_pass"])
    new_acc = float(feat["new_acc"])
    cross_bank = float(feat["cross_bank"])
    n_peers = int(feat["n_peers"])
    age_days = int(feat["age_days"])

    score = 0.5 * rapid_pass + 0.3 * new_acc + 0.2 * cross_bank
    reasons: list[str] = []

    if rapid_pass >= 0.80:
        reasons.append(f"RAPID_PASS_THROUGH: {rapid_pass * 100:.1f}% of inflow forwarded within 6h")
    if new_acc >= 1.0:
        reasons.append(f"NEW_ACCOUNT: Account age {age_days} days (< 30 days)")
    if cross_bank >= 0.50:
        reasons.append(f"CROSS_BANK_ACTIVITY: {cross_bank * 100:.1f}% of peers at external banks")

    if mode == "hub_aware" and age_days >= 365 and n_peers >= 30:
        score *= 0.8
        reasons.append(
            f"HUB_DAMPENING: Mature high-peer hub (age {age_days}d, {n_peers} peers) damped by 0.8x"
        )

    score = round(min(1.0, max(0.0, score)), 4)
    category = categorize_score(score)
    is_flagged = score >= threshold

    if not reasons:
        reasons.append("NORMAL_ACTIVITY: No high-risk behavioral indicators triggered")

    return {
        "account_id": feat["account_id"],
        "rapid_pass": rapid_pass,
        "new_acc": new_acc,
        "cross_bank": cross_bank,
        "n_peers": n_peers,
        "score": score,
        "category": category,
        "is_flagged": is_flagged,
        "reason_codes": reasons,
    }


def score_all_accounts(
    features: dict[str, dict[str, Any]],
    mode: str = "hub_aware",
    threshold: float = 0.70,
) -> list[dict[str, Any]]:
    """Score all accounts and return sorted by descending risk score."""
    results = [score_account(f, mode=mode, threshold=threshold) for f in features.values()]
    results.sort(key=lambda r: r["score"], reverse=True)
    return results
