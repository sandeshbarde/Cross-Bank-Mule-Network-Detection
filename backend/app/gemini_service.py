"""Gemini AI investigative explanation service with deterministic fallback."""

import os
from typing import Any, Optional


def is_gemini_configured() -> bool:
    """Return True if GEMINI_API_KEY is set in the environment."""
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


def _deterministic_explanation(
    account_id: str,
    account_info: dict[str, Any],
    risk_info: dict[str, Any],
    flow_summary: dict[str, Any],
) -> dict[str, Any]:
    """Generate a deterministic, non-AI investigative explanation."""
    score = risk_info.get("score", 0.0)
    category = risk_info.get("category", "Low")
    rapid_pass = risk_info.get("rapid_pass", 0.0)
    new_acc = risk_info.get("new_acc", 0.0)
    cross_bank = risk_info.get("cross_bank", 0.0)
    n_peers = risk_info.get("n_peers", 0)
    reason_codes = risk_info.get("reason_codes", [])

    bullets = []
    if rapid_pass >= 0.7:
        bullets.append(
            f"Rapid pass-through behavior detected ({rapid_pass:.0%} of inbound funds forwarded within 6 hours)."
        )
    if new_acc >= 1.0:
        bullets.append(
            f"Newly opened account (age {account_info.get('age_days', 'N/A')} days, under 30-day threshold)."
        )
    if cross_bank >= 0.5:
        bullets.append(
            f"High cross-bank counterparty ratio ({cross_bank:.0%} of {n_peers} distinct peers at external banks)."
        )
    if account_info.get("age_days", 0) >= 365 and n_peers >= 30:
        bullets.append(
            "Mature high-peer profile consistent with a legitimate remittance hub (hub-aware dampening applied)."
        )
    if not bullets:
        bullets.append("Account activity falls within normal baseline parameters.")

    inbound_total = flow_summary.get("total_inbound", 0.0)
    outbound_total = flow_summary.get("total_outbound", 0.0)

    narrative = (
        f"Account {account_id} ({account_info.get('account_type', 'unknown')}) at bank "
        f"{account_info.get('bank_id', 'unknown')} has a computed risk score of {score:.2f} "
        f"({category}). Total observed volume: ${inbound_total:,.2f} inbound / "
        f"${outbound_total:,.2f} outbound across {n_peers} distinct counterparties. "
        f"Key indicators: {'; '.join(bullets)}"
    )

    return {
        "account_id": account_id,
        "provider": "deterministic-fallback",
        "narrative": narrative,
        "key_indicators": bullets,
        "reason_codes": reason_codes,
        "disclaimer": (
            "This explanation is an investigative aid summarizing computed features. "
            "It does not modify risk scores or constitute a determination of guilt."
        ),
    }


def generate_account_explanation(
    account_id: str,
    account_info: dict[str, Any],
    risk_info: dict[str, Any],
    flow_summary: dict[str, Any],
) -> dict[str, Any]:
    """Generate an investigative explanation using Gemini if configured, else deterministic fallback.

    Gemini is strictly limited to summarizing computed features and never modifies
    risk scores or determines guilt.
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return _deterministic_explanation(account_id, account_info, risk_info, flow_summary)

    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        prompt = (
            "You are an AML compliance assistant. Summarize the following computed risk "
            "indicators for an investigator in 3-4 concise sentences. Do NOT invent numbers, "
            "do NOT change the risk score, and do NOT declare the account guilty.\n\n"
            f"Account ID: {account_id}\n"
            f"Bank: {account_info.get('bank_id')}\n"
            f"Account Age (days): {account_info.get('age_days')}\n"
            f"Risk Score: {risk_info.get('score')} ({risk_info.get('category')})\n"
            f"Features: rapid_pass={risk_info.get('rapid_pass')}, new_acc={risk_info.get('new_acc')}, "
            f"cross_bank={risk_info.get('cross_bank')}, n_peers={risk_info.get('n_peers')}\n"
            f"Reason Codes: {', '.join(risk_info.get('reason_codes', []))}\n"
            f"Inbound Total: ${flow_summary.get('total_inbound', 0):,.2f}, "
            f"Outbound Total: ${flow_summary.get('total_outbound', 0):,.2f}\n"
        )
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )
        text = (response.text or "").strip()
        if not text:
            return _deterministic_explanation(account_id, account_info, risk_info, flow_summary)

        fallback = _deterministic_explanation(account_id, account_info, risk_info, flow_summary)
        fallback["provider"] = "gemini-2.5-flash"
        fallback["narrative"] = text
        return fallback
    except Exception:
        return _deterministic_explanation(account_id, account_info, risk_info, flow_summary)
