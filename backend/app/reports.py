"""Report generation services for CSV and executive summary exports."""

import csv
import io
from typing import Any, Optional

from sqlalchemy import desc
from sqlalchemy.orm import Session

from .models import Account, AuditLog, DetectionRun, InvestigationCase, RiskScore, Transaction


SIMULATION_DISCLAIMER = (
    "SIMULATION DATA DISCLAIMER: All accounts, transactions, and risk scores in this report "
    "are synthetically generated for Cross-Bank Mule Network Detection research and demonstration."
)


def _get_latest_run(db: Session, run_id: Optional[str] = None) -> Optional[DetectionRun]:
    if run_id:
        return db.query(DetectionRun).filter(DetectionRun.id == run_id).first()
    return db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()


def generate_csv_report(db: Session, run_id: Optional[str] = None) -> str:
    """Generate a CSV report of scored accounts from the latest (or specified) detection run."""
    run = _get_latest_run(db, run_id)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "account_id",
            "bank_id",
            "account_type",
            "age_days",
            "rapid_pass",
            "new_acc",
            "cross_bank",
            "n_peers",
            "score",
            "category",
            "is_flagged",
            "reason_codes",
        ]
    )

    if run is not None:
        rows = (
            db.query(RiskScore, Account)
            .join(Account, RiskScore.account_id == Account.id)
            .filter(RiskScore.run_id == run.id)
            .order_by(desc(RiskScore.score))
            .all()
        )
        for rs, acc in rows:
            writer.writerow(
                [
                    rs.account_id,
                    acc.bank_id,
                    acc.account_type,
                    acc.age_days,
                    round(rs.rapid_pass, 4),
                    round(rs.new_acc, 4),
                    round(rs.cross_bank, 4),
                    rs.n_peers,
                    round(rs.score, 4),
                    rs.category,
                    rs.is_flagged,
                    "; ".join(rs.reason_codes or []),
                ]
            )

    return output.getvalue()


def generate_summary_report(db: Session, run_id: Optional[str] = None) -> dict[str, Any]:
    """Generate an executive summary report combining detection, cases, and audit stats."""
    run = _get_latest_run(db, run_id)
    total_accounts = db.query(Account).count()
    total_transactions = db.query(Transaction).count()
    total_cases = db.query(InvestigationCase).count()
    open_cases = db.query(InvestigationCase).filter(InvestigationCase.status == "open").count()
    audit_count = db.query(AuditLog).count()

    category_counts = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    top_flagged: list[dict[str, Any]] = []

    if run is not None:
        scores = (
            db.query(RiskScore, Account)
            .join(Account, RiskScore.account_id == Account.id)
            .filter(RiskScore.run_id == run.id)
            .order_by(desc(RiskScore.score))
            .all()
        )
        for rs, acc in scores:
            category_counts[rs.category] = category_counts.get(rs.category, 0) + 1
            if rs.is_flagged and len(top_flagged) < 20:
                top_flagged.append(
                    {
                        "account_id": rs.account_id,
                        "bank_id": acc.bank_id,
                        "account_type": acc.account_type,
                        "score": round(rs.score, 4),
                        "category": rs.category,
                        "reason_codes": rs.reason_codes or [],
                    }
                )

    return {
        "run_id": run.id if run else None,
        "mode": run.mode if run else None,
        "threshold": run.threshold if run else None,
        "total_accounts": total_accounts,
        "total_transactions": total_transactions,
        "flagged_count": run.flagged_count if run else 0,
        "category_distribution": category_counts,
        "investigation_summary": {
            "total_cases": total_cases,
            "open_cases": open_cases,
        },
        "audit_events_count": audit_count,
        "top_flagged_accounts": top_flagged,
        "simulation_disclaimer": SIMULATION_DISCLAIMER,
    }
