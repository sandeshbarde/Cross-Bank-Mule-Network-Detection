"""Shared audit logging service."""

from typing import Any, Optional

from sqlalchemy.orm import Session

from ..models import AuditLog


def log_audit(
    db: Session,
    actor: str,
    action: str,
    entity_type: str,
    entity_id: str,
    details: Optional[dict[str, Any]] = None,
) -> None:
    """Persist an immutable audit log entry."""
    db.add(
        AuditLog(
            actor=actor,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details or {},
        )
    )
    db.commit()
