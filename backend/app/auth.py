"""Authentication, Argon2 password hashing, JWT tokens, and RBAC dependencies."""

from datetime import datetime, timedelta, timezone
import os
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt

SECRET_KEY = os.getenv("JWT_SECRET_KEY", "cross-bank-mule-detection-dev-secret-key-change-in-prod")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "480"))

ph = PasswordHasher()
security = HTTPBearer(auto_error=False)

# Pre-seeded demo users with Argon2 hashed passwords
_USERS_DB: dict[str, dict] = {
    "admin": {
        "username": "admin",
        "full_name": "System Administrator",
        "role": "Administrator",
        "password_hash": ph.hash("admin123"),
    },
    "analyst": {
        "username": "analyst",
        "full_name": "Senior Fraud Analyst",
        "role": "Fraud Analyst",
        "password_hash": ph.hash("analyst123"),
    },
    "viewer": {
        "username": "viewer",
        "full_name": "Compliance Viewer",
        "role": "Viewer",
        "password_hash": ph.hash("viewer123"),
    },
}


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2 hash."""
    try:
        return ph.verify(password_hash, plain_password)
    except VerifyMismatchError:
        return False


def authenticate_user(username: str, password: str) -> Optional[dict]:
    """Authenticate user credentials and return user dict if valid."""
    user = _USERS_DB.get(username)
    if not user:
        return None
    if not verify_password(password, user["password_hash"]):
        return None
    return {
        "username": user["username"],
        "full_name": user["full_name"],
        "role": user["role"],
    }


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Create a signed JWT access token."""
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    """Decode and validate a JWT access token."""
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> dict:
    """Require a valid Bearer JWT token and return the user payload."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_token(credentials.credentials)
    username = payload.get("sub")
    if not username or username not in _USERS_DB:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    user = _USERS_DB[username]
    return {
        "username": user["username"],
        "full_name": user["full_name"],
        "role": user["role"],
    }


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> Optional[dict]:
    """Return current user if a valid token is provided, else None."""
    if credentials is None or not credentials.credentials:
        return None
    try:
        return get_current_user(credentials)
    except HTTPException:
        return None


def require_roles(*allowed_roles: str):
    """Dependency factory enforcing role-based access control."""

    def _role_checker(current_user: dict = Depends(get_current_user)) -> dict:
        if current_user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{current_user['role']}' is not authorized for this action",
            )
        return current_user

    return _role_checker
