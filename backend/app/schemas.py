"""Pydantic schemas for FastAPI request and response validation."""

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field


# --- Auth ---
class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class UserInfo(BaseModel):
    username: str
    role: str
    full_name: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserInfo


# --- Transactions ---
class TransactionCreate(BaseModel):
    source_account_id: str = Field(..., min_length=1, max_length=32)
    target_account_id: str = Field(..., min_length=1, max_length=32)
    amount: float = Field(..., gt=0)
    tx_type: str = Field(default="transfer", max_length=32)
    timestamp: Optional[datetime] = None


class TransactionOut(BaseModel):
    id: str
    source_account_id: str
    target_account_id: str
    amount: float
    timestamp: datetime
    tx_type: str
    is_suspicious: bool
    chain_id: Optional[str] = None


# --- Accounts & Risk ---
class AccountOut(BaseModel):
    id: str
    bank_id: str
    bank_name: Optional[str] = None
    account_type: str
    age_days: int
    is_mule: bool
    chain_id: Optional[str] = None
    hop_index: Optional[int] = None


class RiskScoreOut(BaseModel):
    account_id: str
    bank_id: Optional[str] = None
    account_type: Optional[str] = None
    age_days: Optional[int] = None
    is_mule: Optional[bool] = None
    rapid_pass: float
    new_acc: float
    cross_bank: float
    n_peers: int
    score: float
    category: str
    is_flagged: bool
    reason_codes: list[str]
    mode: Optional[str] = None
    threshold: Optional[float] = None


# --- Detection & Dataset ---
class DetectionRunRequest(BaseModel):
    mode: str = Field(default="hub_aware", pattern="^(baseline|hub_aware|ml)$")
    threshold: float = Field(default=0.70, ge=0.0, le=1.0)


class DatasetGenerateRequest(BaseModel):
    seed: int = Field(default=42, ge=0, le=999999)
    run_detection: bool = True


# --- Investigation Cases ---
class CaseCreateRequest(BaseModel):
    account_id: str = Field(..., min_length=1, max_length=32)
    status: str = Field(default="open", pattern="^(open|in_review|escalated|closed|false_positive)$")
    priority: str = Field(default="high", pattern="^(low|medium|high|critical)$")
    assigned_to: Optional[str] = Field(default=None, max_length=64)
    notes: Optional[str] = None


class CaseUpdateRequest(BaseModel):
    status: Optional[str] = Field(
        default=None, pattern="^(open|in_review|escalated|closed|false_positive)$"
    )
    priority: Optional[str] = Field(default=None, pattern="^(low|medium|high|critical)$")
    assigned_to: Optional[str] = Field(default=None, max_length=64)
    notes: Optional[str] = None


class CaseOut(BaseModel):
    id: str
    account_id: str
    run_id: Optional[str] = None
    status: str
    priority: str
    assigned_to: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class HealthResponse(BaseModel):
    status: str
    database: str
    accounts_count: int
    transactions_count: int
    latest_run_id: Optional[str] = None
    gemini_configured: bool
    simulation_disclaimer: str = (
        "All data is synthetically generated for AML simulation and research purposes."
    )
