"""FastAPI application for Cross-Bank Mule Network Detection."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
import os
from typing import Any, Optional
import uuid

from fastapi import Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session

from .api import auth_routes, investigation_routes
from .auth import (
    get_optional_user,
    require_roles,
)
from .services.audit_service import log_audit as _log_audit
from .data_generator import generate_synthetic_data, persist_dataset, validate_dataset
from .database import SessionLocal, get_db, init_db
from .features import compute_account_features
from .gemini_service import generate_account_explanation, is_gemini_configured
from .graph_engine import (
    build_transaction_graph,
    find_cross_bank_chains,
    find_suspicious_clusters,
    get_account_flow_summary,
    trace_paths,
)
# Lazy-load ml_engine in endpoints so Windows Application Control blocking sklearn DLLs
# does not prevent FastAPI from starting.
from .models import (
    Account,
    AuditLog,
    Bank,
    DetectionRun,
    InvestigationCase,
    RiskScore,
    Transaction,
)
from .reports import SIMULATION_DISCLAIMER, generate_csv_report, generate_summary_report
from .schemas import (
    CaseCreateRequest,
    CaseOut,
    CaseUpdateRequest,
    DatasetGenerateRequest,
    DetectionRunRequest,
    HealthResponse,
    LoginRequest,
    TokenResponse,
    TransactionCreate,
    UserInfo,
)
from .scoring import categorize_score, score_all_accounts


def _log_audit(
    db: Session,
    actor: str,
    action: str,
    entity_type: str,
    entity_id: str,
    details: Optional[dict[str, Any]] = None,
) -> None:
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


def _run_detection_pipeline(
    db: Session, mode: str = "hub_aware", threshold: float = 0.70, actor: str = "system"
) -> DetectionRun:
    """Compute features, score accounts (rule-based or ML), and persist DetectionRun + RiskScores."""
    accounts = db.query(Account).all()
    transactions = db.query(Transaction).all()

    account_dicts = [
        {
            "id": a.id,
            "bank_id": a.bank_id,
            "account_type": a.account_type,
            "age_days": a.age_days,
            "is_mule": a.is_mule,
        }
        for a in accounts
    ]
    tx_dicts = [
        {
            "id": t.id,
            "source_account_id": t.source_account_id,
            "target_account_id": t.target_account_id,
            "amount": t.amount,
            "timestamp": t.timestamp,
        }
        for t in transactions
    ]

    features_map = compute_account_features(account_dicts, tx_dicts)
    run_id = str(uuid.uuid4())

    if mode == "ml":
        try:
            from .ml_engine import predict_mule_probabilities, train_mule_model
        except ImportError as exc:
            raise HTTPException(
                status_code=503,
                detail=f"ML engine unavailable in this environment: {exc}",
            ) from exc
        train_res = train_mule_model(account_dicts, features_map)
        model_path = train_res.get("model_path") or train_res.get("artifact_path")
        prob_rows = predict_mule_probabilities(account_dicts, features_map, model_path=model_path)
        probs = {
            row["account_id"]: float(
                row.get("mule_probability", row.get("probability", row.get("score", 0.0)))
            )
            for row in prob_rows
        }
        scored_rows = []
        for acc in account_dicts:
            aid = acc["id"]
            feat = features_map[aid]
            prob = float(probs.get(aid, 0.0))
            cat = categorize_score(prob)
            reasons = ["ML_GRADIENT_BOOSTING"]
            if feat["rapid_pass"] >= 0.8:
                reasons.append("RAPID_PASS_THROUGH")
            if feat["new_acc"] >= 1.0:
                reasons.append("NEW_ACCOUNT")
            if feat["cross_bank"] >= 0.5:
                reasons.append("CROSS_BANK_ACTIVITY")
            scored_rows.append(
                {
                    "account_id": aid,
                    "rapid_pass": feat["rapid_pass"],
                    "new_acc": feat["new_acc"],
                    "cross_bank": feat["cross_bank"],
                    "n_peers": feat["n_peers"],
                    "score": prob,
                    "category": cat,
                    "is_flagged": prob >= threshold,
                    "reason_codes": reasons,
                }
            )
        metrics = train_res.get("metrics", {})
    else:
        scored_rows = score_all_accounts(
            features_map, mode=mode, threshold=threshold
        )
        # Compute confusion metrics against ground-truth is_mule
        acc_mule = {a["id"]: bool(a["is_mule"]) for a in account_dicts}
        tp = sum(1 for r in scored_rows if r["is_flagged"] and acc_mule.get(r["account_id"], False))
        fp = sum(1 for r in scored_rows if r["is_flagged"] and not acc_mule.get(r["account_id"], False))
        fn = sum(1 for r in scored_rows if not r["is_flagged"] and acc_mule.get(r["account_id"], False))
        tn = sum(1 for r in scored_rows if not r["is_flagged"] and not acc_mule.get(r["account_id"], False))
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
        fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
        metrics = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "fpr": round(fpr, 4),
            "confusion_matrix": {"tp": tp, "fp": fp, "fn": fn, "tn": tn},
        }

    flagged_count = sum(1 for r in scored_rows if r["is_flagged"])
    run = DetectionRun(
        id=run_id,
        mode=mode,
        threshold=threshold,
        total_accounts=len(scored_rows),
        flagged_count=flagged_count,
        metrics=metrics,
    )
    db.add(run)
    db.flush()

    for r in scored_rows:
        db.add(
            RiskScore(
                run_id=run_id,
                account_id=r["account_id"],
                rapid_pass=r["rapid_pass"],
                new_acc=r["new_acc"],
                cross_bank=r["cross_bank"],
                n_peers=r["n_peers"],
                score=r["score"],
                category=r["category"],
                is_flagged=r["is_flagged"],
                reason_codes=r["reason_codes"],
            )
        )
    db.commit()
    db.refresh(run)

    _log_audit(
        db,
        actor=actor,
        action="detection_run",
        entity_type="detection_run",
        entity_id=run.id,
        details={"mode": mode, "threshold": threshold, "flagged_count": flagged_count},
    )
    return run


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite DB and seed default dataset + initial detection if empty."""
    init_db()
    db = SessionLocal()
    try:
        if db.query(Account).count() == 0:
            dataset = generate_synthetic_data(seed=42)
            persist_dataset(db, dataset, clear_existing=True)
        if db.query(DetectionRun).count() == 0:
            _run_detection_pipeline(db, mode="hub_aware", threshold=0.70, actor="system")
    finally:
        db.close()
    yield


app = FastAPI(
    title="Cross-Bank Mule Network Detection API",
    version="1.0.0",
    description="Enterprise AML & Cross-Bank Mule Network Detection Backend",
    lifespan=lifespan,
)

_cors_env = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,https://cross-bank-mule-network-detection.vercel.app",
)
_allowed_origins = [origin.strip() for origin in _cors_env.split(",") if origin.strip() and origin.strip() != "*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_routes.router)
app.include_router(investigation_routes.router)


# --- Root & Health ---
@app.get("/")
def root():
    return {
        "name": "FIN06 Intelligence X — Cross-Bank Mule Network Detection API",
        "status": "ok",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)):
    latest_run = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()
    return HealthResponse(
        status="ok",
        database="sqlite",
        accounts_count=db.query(Account).count(),
        transactions_count=db.query(Transaction).count(),
        latest_run_id=latest_run.id if latest_run else None,
        gemini_configured=is_gemini_configured(),
    )


# --- Transactions ---
@app.get("/api/transactions")
def list_transactions(
    search: Optional[str] = Query(default=None),
    bank_id: Optional[str] = Query(default=None),
    min_amount: Optional[float] = Query(default=None, ge=0),
    suspicious_only: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    q = db.query(Transaction)
    if search:
        like = f"%{search}%"
        q = q.filter(
            or_(
                Transaction.id.ilike(like),
                Transaction.source_account_id.ilike(like),
                Transaction.target_account_id.ilike(like),
            )
        )
    if min_amount is not None:
        q = q.filter(Transaction.amount >= min_amount)
    if suspicious_only:
        q = q.filter(Transaction.is_suspicious.is_(True))
    if bank_id:
        bank_acc_ids = [a.id for a in db.query(Account.id).filter(Account.bank_id == bank_id).all()]
        q = q.filter(
            or_(
                Transaction.source_account_id.in_(bank_acc_ids),
                Transaction.target_account_id.in_(bank_acc_ids),
            )
        )
    total = q.count()
    items = q.order_by(desc(Transaction.timestamp)).offset(offset).limit(limit).all()
    return {
        "total": total,
        "items": [
            {
                "id": t.id,
                "source_account_id": t.source_account_id,
                "target_account_id": t.target_account_id,
                "amount": t.amount,
                "timestamp": t.timestamp,
                "tx_type": t.tx_type,
                "is_suspicious": t.is_suspicious,
                "chain_id": t.chain_id,
            }
            for t in items
        ],
    }


@app.post("/api/transactions", status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("Administrator", "Fraud Analyst")),
):
    if payload.source_account_id == payload.target_account_id:
        raise HTTPException(status_code=400, detail="Source and target accounts must differ")
    src = db.query(Account).filter(Account.id == payload.source_account_id).first()
    tgt = db.query(Account).filter(Account.id == payload.target_account_id).first()
    if not src or not tgt:
        raise HTTPException(status_code=404, detail="Source or target account not found")

    tx = Transaction(
        id=str(uuid.uuid4()),
        source_account_id=payload.source_account_id,
        target_account_id=payload.target_account_id,
        amount=payload.amount,
        timestamp=payload.timestamp or datetime.now(timezone.utc),
        tx_type=payload.tx_type,
        is_suspicious=False,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)

    actor = current_user["username"] if current_user else "api_client"
    _log_audit(
        db,
        actor=actor,
        action="create_transaction",
        entity_type="transaction",
        entity_id=tx.id,
        details={"amount": tx.amount, "source": tx.source_account_id, "target": tx.target_account_id},
    )
    return {
        "id": tx.id,
        "source_account_id": tx.source_account_id,
        "target_account_id": tx.target_account_id,
        "amount": tx.amount,
        "timestamp": tx.timestamp,
        "tx_type": tx.tx_type,
        "is_suspicious": tx.is_suspicious,
        "chain_id": tx.chain_id,
    }


# --- Accounts & Risk ---
@app.get("/api/accounts")
def list_accounts(
    bank_id: Optional[str] = Query(default=None),
    account_type: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    q = db.query(Account, Bank.name).join(Bank, Account.bank_id == Bank.id)
    if bank_id:
        q = q.filter(Account.bank_id == bank_id)
    if account_type:
        q = q.filter(Account.account_type == account_type)
    total = q.count()
    rows = q.offset(offset).limit(limit).all()
    return {
        "total": total,
        "items": [
            {
                "id": a.id,
                "bank_id": a.bank_id,
                "bank_name": bname,
                "account_type": a.account_type,
                "age_days": a.age_days,
                "is_mule": a.is_mule,
                "chain_id": a.chain_id,
                "hop_index": a.hop_index,
            }
            for a, bname in rows
        ],
    }


@app.get("/api/accounts/risk")
def list_account_risks(
    category: Optional[str] = Query(default=None),
    flagged_only: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    latest_run = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()
    if not latest_run:
        return {"run_id": None, "total": 0, "items": []}

    q = (
        db.query(RiskScore, Account)
        .join(Account, RiskScore.account_id == Account.id)
        .filter(RiskScore.run_id == latest_run.id)
    )
    if category:
        q = q.filter(RiskScore.category == category)
    if flagged_only:
        q = q.filter(RiskScore.is_flagged.is_(True))

    total = q.count()
    rows = q.order_by(desc(RiskScore.score)).offset(offset).limit(limit).all()
    return {
        "run_id": latest_run.id,
        "mode": latest_run.mode,
        "threshold": latest_run.threshold,
        "total": total,
        "items": [
            {
                "account_id": rs.account_id,
                "bank_id": acc.bank_id,
                "account_type": acc.account_type,
                "age_days": acc.age_days,
                "is_mule": acc.is_mule,
                "rapid_pass": round(rs.rapid_pass, 4),
                "new_acc": round(rs.new_acc, 4),
                "cross_bank": round(rs.cross_bank, 4),
                "n_peers": rs.n_peers,
                "score": round(rs.score, 4),
                "category": rs.category,
                "is_flagged": rs.is_flagged,
                "reason_codes": rs.reason_codes or [],
                "mode": latest_run.mode,
                "threshold": latest_run.threshold,
            }
            for rs, acc in rows
        ],
    }


@app.get("/api/accounts/{account_id}")
def get_account_detail(account_id: str, db: Session = Depends(get_db)):
    acc = db.query(Account).filter(Account.id == account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")

    latest_run = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()
    risk = None
    if latest_run:
        rs = (
            db.query(RiskScore)
            .filter(RiskScore.run_id == latest_run.id, RiskScore.account_id == account_id)
            .first()
        )
        if rs:
            risk = {
                "rapid_pass": round(rs.rapid_pass, 4),
                "new_acc": round(rs.new_acc, 4),
                "cross_bank": round(rs.cross_bank, 4),
                "n_peers": rs.n_peers,
                "score": round(rs.score, 4),
                "category": rs.category,
                "is_flagged": rs.is_flagged,
                "reason_codes": rs.reason_codes or [],
            }

    txs = db.query(Transaction).all()
    accs = db.query(Account).all()
    graph = build_transaction_graph(
        [{"id": a.id, "bank_id": a.bank_id, "account_type": a.account_type, "age_days": a.age_days, "is_mule": a.is_mule} for a in accs],
        [
            {
                "id": t.id,
                "source_account_id": t.source_account_id,
                "target_account_id": t.target_account_id,
                "amount": t.amount,
                "timestamp": t.timestamp,
            }
            for t in txs
        ],
    )
    flow = get_account_flow_summary(graph, account_id)
    cases = db.query(InvestigationCase).filter(InvestigationCase.account_id == account_id).all()

    return {
        "account": {
            "id": acc.id,
            "bank_id": acc.bank_id,
            "account_type": acc.account_type,
            "age_days": acc.age_days,
            "is_mule": acc.is_mule,
            "chain_id": acc.chain_id,
            "hop_index": acc.hop_index,
        },
        "risk": risk,
        "flow_summary": flow,
        "cases": [
            {
                "id": c.id,
                "status": c.status,
                "priority": c.priority,
                "assigned_to": c.assigned_to,
                "notes": c.notes,
                "updated_at": c.updated_at,
            }
            for c in cases
        ],
    }


@app.get("/api/accounts/{account_id}/explain")
def explain_account(account_id: str, db: Session = Depends(get_db)):
    detail = get_account_detail(account_id, db)
    explanation = generate_account_explanation(
        account_id=account_id,
        account_info=detail["account"],
        risk_info=detail["risk"] or {},
        flow_summary=detail["flow_summary"],
    )
    account = db.query(Account).filter(Account.id == account_id).first()
    transactions = (
        db.query(Transaction)
        .filter(
            (Transaction.source_account_id == account_id)
            | (Transaction.target_account_id == account_id)
        )
        .order_by(desc(Transaction.timestamp))
        .all()
    )
    latest_run = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()
    risk = detail["risk"] or {}
    if latest_run:
        rs = (
            db.query(RiskScore)
            .filter(RiskScore.run_id == latest_run.id, RiskScore.account_id == account_id)
            .first()
        )
        if rs:
            risk = {
                "rapid_pass": rs.rapid_pass,
                "new_acc": rs.new_acc,
                "cross_bank": rs.cross_bank,
                "n_peers": rs.n_peers,
                "score": rs.score,
                "category": rs.category,
                "is_flagged": rs.is_flagged,
                "reason_codes": rs.reason_codes or [],
            }

    peers: dict[str, dict[str, Any]] = {}
    for tx in transactions:
        outbound = tx.source_account_id == account_id
        peer_id = tx.target_account_id if outbound else tx.source_account_id
        peer = peers.setdefault(
            peer_id,
            {"account_id": peer_id, "total_amount": 0.0, "tx_count": 0, "relationship": "counterparty"},
        )
        peer["total_amount"] += tx.amount
        peer["tx_count"] += 1
    peer_accounts = {
        row.id: row.bank_id
        for row in db.query(Account.id, Account.bank_id).filter(Account.id.in_(peers)).all()
    } if peers else {}
    connected_accounts = [
        {
            **peer,
            "bank_id": peer_accounts.get(peer_id, "unknown"),
            "total_amount": round(peer["total_amount"], 2),
        }
        for peer_id, peer in sorted(peers.items(), key=lambda item: item[1]["total_amount"], reverse=True)
    ]

    inbound = [tx for tx in transactions if tx.target_account_id == account_id]
    outbound = [tx for tx in transactions if tx.source_account_id == account_id]
    counterparties = {peer_id: peer_accounts.get(peer_id, "unknown") for peer_id in peers}
    timeline = [
        {
            "timestamp": tx.timestamp,
            "direction": "outbound" if tx.source_account_id == account_id else "inbound",
            "counterparty_id": tx.target_account_id if tx.source_account_id == account_id else tx.source_account_id,
            "counterparty_bank": counterparties.get(
                tx.target_account_id if tx.source_account_id == account_id else tx.source_account_id
            ),
            "amount": tx.amount,
            "transaction_id": tx.id,
        }
        for tx in transactions[:300]
    ]
    score = float(risk.get("score", 0.0))
    return {
        **explanation,
        "account": {
            "account_id": account.id,
            "bank_id": account.bank_id,
            "account_type": account.account_type,
            "age_days": account.age_days,
        },
        "risk_score": {
            "account_id": account_id,
            "bank_id": account.bank_id,
            "risk_score": score,
            "category": risk.get("category", "Low"),
            "detection_variant": latest_run.mode if latest_run else "unscored",
            "threshold": latest_run.threshold if latest_run else 0.7,
            "features": {
                "rapid_pass": float(risk.get("rapid_pass", 0.0)),
                "new_acc": float(risk.get("new_acc", 0.0)),
                "cross_bank": float(risk.get("cross_bank", 0.0)),
                "n_peers": int(risk.get("n_peers", 0)),
            },
            "reason_codes": risk.get("reason_codes", []),
        },
        "inbound_summary": {
            "total_amount": round(sum(tx.amount for tx in inbound), 2),
            "tx_count": len(inbound),
            "unique_senders": len({tx.source_account_id for tx in inbound}),
        },
        "outbound_summary": {
            "total_amount": round(sum(tx.amount for tx in outbound), 2),
            "tx_count": len(outbound),
            "unique_receivers": len({tx.target_account_id for tx in outbound}),
        },
        "timeline": timeline,
        "connected_accounts": connected_accounts,
        "ai_explanation": explanation.get("narrative", ""),
    }


# --- Graph ---
def _build_graph_from_db(db: Session):
    accs = db.query(Account).all()
    txs = db.query(Transaction).all()
    return build_transaction_graph(
        [{"id": a.id, "bank_id": a.bank_id, "account_type": a.account_type, "age_days": a.age_days, "is_mule": a.is_mule} for a in accs],
        [
            {
                "id": t.id,
                "source_account_id": t.source_account_id,
                "target_account_id": t.target_account_id,
                "amount": t.amount,
                "timestamp": t.timestamp,
            }
            for t in txs
        ],
    )


@app.get("/api/graph")
def get_graph(
    flagged_only: bool = Query(default=False),
    limit_nodes: int = Query(default=150, ge=10, le=700),
    db: Session = Depends(get_db),
):
    latest_run = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()
    score_map: dict[str, RiskScore] = {}
    if latest_run:
        for rs in db.query(RiskScore).filter(RiskScore.run_id == latest_run.id).all():
            score_map[rs.account_id] = rs

    accs = db.query(Account).all()
    if flagged_only:
        selected_ids = {aid for aid, rs in score_map.items() if rs.is_flagged}
    else:
        sorted_accs = sorted(
            accs,
            key=lambda a: score_map[a.id].score if a.id in score_map else 0.0,
            reverse=True,
        )
        selected_ids = {a.id for a in sorted_accs[:limit_nodes]}

    nodes = []
    for a in accs:
        if a.id not in selected_ids:
            continue
        rs = score_map.get(a.id)
        nodes.append(
            {
                "id": a.id,
                "bank_id": a.bank_id,
                "account_type": a.account_type,
                "is_mule": a.is_mule,
                "score": round(rs.score, 4) if rs else 0.0,
                "category": rs.category if rs else "Low",
                "is_flagged": rs.is_flagged if rs else False,
            }
        )

    txs = (
        db.query(Transaction)
        .filter(
            Transaction.source_account_id.in_(selected_ids),
            Transaction.target_account_id.in_(selected_ids),
        )
        .all()
    )
    edges = [
        {
            "id": t.id,
            "source": t.source_account_id,
            "target": t.target_account_id,
            "amount": t.amount,
            "is_suspicious": t.is_suspicious,
        }
        for t in txs
    ]
    return {"nodes": nodes, "edges": edges}


@app.get("/api/graph/clusters")
def get_graph_clusters(db: Session = Depends(get_db)):
    graph = _build_graph_from_db(db)
    latest_run = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()
    scores_map = {}
    if latest_run:
        scores_map = {
            rs.account_id: rs.score
            for rs in db.query(RiskScore).filter(RiskScore.run_id == latest_run.id).all()
        }
    clusters = find_suspicious_clusters(graph, scores_map)
    chains = find_cross_bank_chains(graph)
    return {"clusters": clusters, "cross_bank_chains": chains[:25]}


@app.get("/api/graph/path/{account_id}")
def get_graph_path(
    account_id: str,
    depth: int = Query(default=3, ge=1, le=5),
    db: Session = Depends(get_db),
):
    acc = db.query(Account).filter(Account.id == account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")
    graph = _build_graph_from_db(db)
    paths = trace_paths(graph, account_id, max_depth=depth)
    return {"account_id": account_id, "depth": depth, "paths": paths}


# --- Metrics & Dashboard ---
@app.get("/api/metrics")
def get_metrics(db: Session = Depends(get_db)):
    latest_run = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()
    accounts = db.query(Account).all()
    transactions = db.query(Transaction).all()
    account_dicts = [
        {
            "id": a.id,
            "bank_id": a.bank_id,
            "account_type": a.account_type,
            "age_days": a.age_days,
            "is_mule": a.is_mule,
        }
        for a in accounts
    ]
    tx_dicts = [
        {
            "id": t.id,
            "source_account_id": t.source_account_id,
            "target_account_id": t.target_account_id,
            "amount": t.amount,
            "timestamp": t.timestamp,
        }
        for t in transactions
    ]
    features_map = compute_account_features(account_dicts, tx_dicts)
    try:
        from .ml_engine import compare_models
        comparison = compare_models(account_dicts, features_map)
    except ImportError as exc:
        comparison = {
            "error": f"ML engine unavailable in this environment: {exc}",
            "rule_based_only": True,
        }
    return {
        "latest_run": {
            "id": latest_run.id,
            "mode": latest_run.mode,
            "threshold": latest_run.threshold,
            "flagged_count": latest_run.flagged_count,
            "metrics": latest_run.metrics,
        }
        if latest_run
        else None,
        "model_comparison": comparison,
    }


@app.get("/api/dashboard/summary")
def get_dashboard_summary(db: Session = Depends(get_db)):
    latest_run = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).first()
    total_accounts = db.query(Account).count()
    total_transactions = db.query(Transaction).count()
    total_banks = db.query(Bank).count()
    open_cases = db.query(InvestigationCase).filter(InvestigationCase.status == "open").count()

    category_counts = {"Low": 0, "Medium": 0, "High": 0, "Critical": 0}
    if latest_run:
        for rs in db.query(RiskScore).filter(RiskScore.run_id == latest_run.id).all():
            category_counts[rs.category] = category_counts.get(rs.category, 0) + 1

    recent_audit = db.query(AuditLog).order_by(desc(AuditLog.created_at)).limit(10).all()

    return {
        "total_accounts": total_accounts,
        "total_transactions": total_transactions,
        "total_banks": total_banks,
        "flagged_accounts": latest_run.flagged_count if latest_run else 0,
        "open_cases": open_cases,
        "latest_run_mode": latest_run.mode if latest_run else None,
        "latest_run_metrics": latest_run.metrics if latest_run else None,
        "risk_distribution": category_counts,
        "recent_activity": [
            {
                "id": log.id,
                "actor": log.actor,
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "created_at": log.created_at,
            }
            for log in recent_audit
        ],
        "simulation_disclaimer": SIMULATION_DISCLAIMER,
    }


# --- Detection & Dataset Generation ---
@app.post("/api/detection/run")
def run_detection(
    payload: DetectionRunRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("Administrator")),
):
    actor = current_user["username"]
    run = _run_detection_pipeline(db, mode=payload.mode, threshold=payload.threshold, actor=actor)
    return {
        "run_id": run.id,
        "mode": run.mode,
        "threshold": run.threshold,
        "total_accounts": run.total_accounts,
        "flagged_count": run.flagged_count,
        "metrics": run.metrics,
    }


@app.post("/api/dataset/generate")
def generate_dataset(
    payload: DatasetGenerateRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(require_roles("Administrator")),
):
    dataset = generate_synthetic_data(seed=payload.seed)
    validation = validate_dataset(dataset.banks, dataset.accounts, dataset.transactions)
    persist_dataset(db, dataset, clear_existing=True)

    run_summary = None
    actor = current_user["username"]
    if payload.run_detection:
        run = _run_detection_pipeline(db, mode="hub_aware", threshold=0.70, actor=actor)
        run_summary = {"run_id": run.id, "flagged_count": run.flagged_count}

    _log_audit(
        db,
        actor=actor,
        action="generate_dataset",
        entity_type="dataset",
        entity_id=str(payload.seed),
        details={"accounts": len(dataset.accounts), "transactions": len(dataset.transactions)},
    )

    return {
        "seed": payload.seed,
        "accounts_count": len(dataset.accounts),
        "transactions_count": len(dataset.transactions),
        "validation": validation,
        "detection_run": run_summary,
    }


# --- Temporal Intelligence & Drift Monitoring ---
@app.get("/api/accounts/{account_id}/temporal")
def get_account_temporal_profile(account_id: str, db: Session = Depends(get_db)):
    from app.intelligence import compute_temporal_profile

    acc = db.query(Account).filter(Account.id == account_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Account not found")

    txs = (
        db.query(Transaction)
        .filter(
            (Transaction.source_account_id == account_id)
            | (Transaction.target_account_id == account_id)
        )
        .order_by(Transaction.timestamp)
        .all()
    )
    tx_dicts = [
        {
            "source_account_id": t.source_account_id,
            "target_account_id": t.target_account_id,
            "amount": t.amount,
            "timestamp": t.timestamp,
        }
        for t in txs
    ]
    return compute_temporal_profile(account_id, tx_dicts)


@app.get("/api/monitoring/drift")
def get_feature_drift_report(db: Session = Depends(get_db)):
    from app.intelligence import compute_drift_report

    runs = db.query(DetectionRun).order_by(desc(DetectionRun.created_at)).limit(2).all()
    if not runs:
        return compute_drift_report([], [])

    current_run = runs[0]
    baseline_run = runs[1] if len(runs) > 1 else runs[0]

    def _run_features(run_id: str) -> list[dict]:
        rows = db.query(RiskScore).filter(RiskScore.run_id == run_id).all()
        return [
            {
                "rapid_pass": r.rapid_pass,
                "new_acc": r.new_acc,
                "cross_bank": r.cross_bank,
                "n_peers": r.n_peers,
            }
            for r in rows
        ]

    report = compute_drift_report(_run_features(baseline_run.id), _run_features(current_run.id))
    report["baseline_run_id"] = baseline_run.id
    report["current_run_id"] = current_run.id
    return report
