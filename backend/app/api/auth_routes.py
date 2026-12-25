"""Authentication API routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth import authenticate_user, create_access_token, get_current_user
from ..database import get_db
from ..schemas import LoginRequest, TokenResponse, UserInfo
from ..services.audit_service import log_audit

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = authenticate_user(payload.username, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    token = create_access_token({"sub": user["username"], "role": user["role"]})
    log_audit(db, actor=user["username"], action="login", entity_type="user", entity_id=user["username"])
    return TokenResponse(access_token=token, user=UserInfo(**user))


@router.get("/me", response_model=UserInfo)
def auth_me(current_user: dict = Depends(get_current_user)):
    return UserInfo(**current_user)
