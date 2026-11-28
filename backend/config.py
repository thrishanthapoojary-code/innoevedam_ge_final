from __future__ import annotations
import os
from datetime import datetime, timezone
from dotenv import load_dotenv

load_dotenv()

FIREBASE_SERVICE_ACCOUNT_JSON = (
    os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    or os.getenv("FIREBASE_CREDENTIALS_JSON", "").strip()
)
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
FRONTEND_URL = os.getenv("FRONTEND_URL", "").strip()
CACHE_TTL_SECONDS = 30


def _normalize_origin(raw: str) -> str:
    cleaned = raw.strip().strip("'\"").rstrip("/")
    if not cleaned:
        return ""
    if cleaned == "*":
        return "*"
    if not cleaned.startswith(("http://", "https://")):
        cleaned = f"https://{cleaned}"
    return cleaned


_raw_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "http://localhost:3000",
]
if FRONTEND_URL:
    normalized_frontend = _normalize_origin(FRONTEND_URL)
    if normalized_frontend:
        _raw_origins.append(normalized_frontend)

for extra in os.getenv("ALLOWED_ORIGINS", "").split(","):
    normalized_extra = _normalize_origin(extra)
    if normalized_extra:
        _raw_origins.append(normalized_extra)

ALLOWED_ORIGINS = list(dict.fromkeys(_raw_origins))

# Allow Vercel production & preview deployments (*.vercel.app) by default unless overridden
_default_origin_regex = r"^https://[a-zA-Z0-9-]+\.vercel\.app$"
ALLOWED_ORIGIN_REGEX: str | None = (
    os.getenv("ALLOWED_ORIGIN_REGEX", _default_origin_regex).strip() or None
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)
