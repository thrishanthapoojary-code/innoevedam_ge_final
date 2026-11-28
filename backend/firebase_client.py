from __future__ import annotations
import base64
import json
import os
from pathlib import Path
from typing import Any, Callable, Optional
import firebase_admin
from firebase_admin import auth, credentials, firestore
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from config import FIREBASE_SERVICE_ACCOUNT_JSON, utc_now

_BASE_DIR = Path(__file__).resolve().parent
_FALLBACK_KEY_FILES = [
    _BASE_DIR / "serviceAccountKey.json",
    Path("/etc/secrets/serviceAccountKey.json"),
]


def _normalize_cert_dict(data: dict[str, Any]) -> dict[str, Any]:
    normalized = dict(data)
    private_key = normalized.get("private_key")
    if isinstance(private_key, str):
        normalized["private_key"] = private_key.replace("\\n", "\n")
    return normalized


def _parse_service_account_value(raw_value: str) -> credentials.Base:
    cleaned = raw_value.strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in ("'", '"'):
        cleaned = cleaned[1:-1].strip()

    if cleaned.startswith("{"):
        parsed = json.loads(cleaned)
        return credentials.Certificate(_normalize_cert_dict(parsed))

    candidate = Path(cleaned)
    if candidate.is_file():
        return credentials.Certificate(str(candidate))

    try:
        decoded_bytes = base64.b64decode(cleaned, validate=False)
        decoded_str = decoded_bytes.decode("utf-8").strip()
        if decoded_str.startswith("{"):
            parsed = json.loads(decoded_str)
            return credentials.Certificate(_normalize_cert_dict(parsed))
    except Exception:
        pass

    raise RuntimeError(
        "Invalid FIREBASE_SERVICE_ACCOUNT_JSON value: expected JSON string, base64 JSON, or valid file path."
    )


def _resolve_credentials() -> credentials.Base | None:
    if FIREBASE_SERVICE_ACCOUNT_JSON:
        return _parse_service_account_value(FIREBASE_SERVICE_ACCOUNT_JSON)

    for key_file in _FALLBACK_KEY_FILES:
        if key_file.is_file():
            return credentials.Certificate(str(key_file))

    if os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "").strip():
        return credentials.ApplicationDefault()

    return None


def get_firebase_app() -> firebase_admin.App:
    if firebase_admin._apps:
        return firebase_admin.get_app()

    try:
        cred = _resolve_credentials()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Firebase Admin credential initialization failed: {exc}",
        ) from exc

    if cred is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Firebase Admin SDK is not initialized on backend. "
                "Set FIREBASE_SERVICE_ACCOUNT_JSON on Render or mount serviceAccountKey.json."
            ),
        )
    return firebase_admin.initialize_app(cred)


class _FirestoreProxy:
    def _client(self):
        app = get_firebase_app()
        return firestore.client(app=app)

    def collection(self, *args: Any, **kwargs: Any):
        return self._client().collection(*args, **kwargs)

    def batch(self):
        return self._client().batch()


try:
    if _resolve_credentials() is not None and not firebase_admin._apps:
        firebase_admin.initialize_app(_resolve_credentials())
except Exception:
    pass

db = _FirestoreProxy()

bearer_scheme = HTTPBearer(auto_error=False)


def _bootstrap_user_profile(uid: str, decoded: dict[str, Any]) -> dict[str, Any]:
    email = str(decoded.get("email") or "")
    display_name = str(
        decoded.get("name")
        or (email.split("@")[0] if email else "Workspace User")
    )
    parts = [p for p in display_name.replace(".", " ").replace("_", " ").split() if p]
    initials = (
        "".join(p[0] for p in parts[:2]).upper()
        if parts
        else (email[:2].upper() if email else "WU")
    )

    existing_admins = list(
        db.collection("users").where("role", "==", "admin").limit(1).stream()
    )
    claimed_role = decoded.get("role")
    if not existing_admins:
        assigned_role = "admin"
    elif claimed_role in ("admin", "manager", "member"):
        assigned_role = str(claimed_role)
    else:
        assigned_role = "member"

    team_id = str(decoded.get("teamId") or "team_product_ops")
    now = utc_now()
    profile_doc = {
        "email": email,
        "name": display_name,
        "initials": initials,
        "title": "System Admin" if assigned_role == "admin" else "Team Member",
        "role": assigned_role,
        "teamId": team_id,
        "createdAt": now,
        "updatedAt": now,
    }
    db.collection("users").document(uid).set(profile_doc, merge=True)
    return profile_doc


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> dict[str, Any]:
    if creds is None or not creds.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization Bearer token",
        )

    app = get_firebase_app()
    try:
        decoded = auth.verify_id_token(creds.credentials, app=app)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired Firebase ID token: {exc}",
        ) from exc

    uid = decoded.get("uid")
    if not uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed Firebase token payload",
        )

    user_snap = db.collection("users").document(uid).get()
    if not user_snap.exists:
        user_data = _bootstrap_user_profile(uid, decoded)
    else:
        user_data = user_snap.to_dict() or {}

    return {
        "uid": uid,
        "email": user_data.get("email") or decoded.get("email", ""),
        "role": user_data.get("role", "member"),
        "teamId": user_data.get("teamId", "team_product_ops"),
    }


def verify_admin(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> dict[str, Any]:
    user = get_current_user(creds)
    if user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role required (users/{uid}.role must equal 'admin')",
        )
    return user


def require_roles(*allowed_roles: str) -> Callable[[dict[str, Any]], dict[str, Any]]:
    def _role_guard(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
        if user.get("role") not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return user

    return _role_guard
