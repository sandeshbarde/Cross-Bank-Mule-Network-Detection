"""Investigation cases, reports, and audit log API routes."""

from datetime import datetime, timezone
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from ..auth import require_roles
from ..database import get_db
from ..models import Account, AuditLog, DetectionRun, InvestigationCase
from ..reports import generate_csv_report, generate_summary_report
from ..schemas import CaseCreateRequest, CaseOut, CaseUpdateRequest
from ..services.audit_service import log_audit

router = APIRouter(prefix="/api", tags=["investigation"])


@router.get("/cases", response_model=list[CaseOut])
def list_cases(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    q = db.query(InvestigationCase)
    if status_filter:
        q = q.filter(InvestigationCase.status == status_filter)
    return q.order_by(desc(InvestigationCase.updated_at)).all()


@router.post("/cases", response_model=CaseOut, status_code=status.HTTP_201_CREATED)
def create_case(
    payload: CaseCreateRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("Administrator", "Fraud Analyst")),
):
    acc = db.query(Account).filter(Account.id == payload.account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")
    latest_run = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()
    case = InvestigationCase(
        id=str(uuid.uuid4()),
        account_id=payload.account_id,
        run_id=latest_run.id if latest_run else None,
        status=payload.status,
        priority=payload.priority,
        assigned_to=payload.assigned_to or (current_user["username"] if current_user else None),
        notes=payload.notes,
    )
    db.add(case)
    db.commit()
    db.refresh(case)

    actor = current_user["username"] if current_user else "api_client"
    log_audit(db, actor=actor, action="create_case", entity_type="case", entity_id=case.id)
    return case


@router.patch("/cases/{case_id}", response_model=CaseOut)
def update_case(
    case_id: str,
    payload: CaseUpdateRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("Administrator", "Fraud Analyst")),
):
    case = db.query(InvestigationCase).filter(InvestigationCase.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Investigation case not found")
    if payload.status is not None:
        case.status = payload.status
    if payload.priority is not None:
        case.priority = payload.priority
    if payload.assigned_to is not None:
        case.assigned_to = payload.assigned_to
    if payload.notes is not None:
        case.notes = payload.notes
    case.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(case)

    actor = current_user["username"] if current_user else "api_client"
    log_audit(db, actor=actor, action="update_case", entity_type="case", entity_id=case.id)
    return case


@router.get("/reports/csv")
def export_csv_report(run_id: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    csv_data = generate_csv_report(db, run_id=run_id)
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=mule_detection_report.csv"},
    )


@router.get("/reports/summary")
def export_summary_report(run_id: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    return generate_summary_report(db, run_id=run_id)


@router.get("/audit-logs")
def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
    _user: dict = Depends(require_roles("Administrator", "Fraud Analyst", "Viewer")),
):
    logs = db.query(AuditLog).order_by(desc(AuditLog.created_at)).limit(limit).all()
    return [
        {
            "id": l.id,
            "actor": l.actor,
            "action": l.action,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "details": l.details,
            "created_at": l.created_at,
        }
        for l in logs
    ]
