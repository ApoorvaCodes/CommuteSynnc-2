import uuid
from base64 import b64decode
from datetime import datetime, timedelta, timezone

import jwt
from passlib.context import CryptContext

from app.settings import settings

pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(pw: str) -> str:
    return pwd.hash(pw)


def verify_password(pw: str, h: str) -> bool:
    return pwd.verify(pw, h)


_secret = b64decode(settings.jwt_signing_key_b64)
# HS256 keys must be at least 256 bits (RFC 7518 §3.2). Fail loud at startup
# rather than silently accepting a weak demo key.
if len(_secret) < 32:
    raise RuntimeError("JWT_SIGNING_KEY_B64 must decode to >= 32 bytes for HS256")


def issue_access_token(
    *, user_id: uuid.UUID, tenant_id: uuid.UUID, device_id: str
) -> tuple[str, int]:
    now = datetime.now(tz=timezone.utc)
    exp = now + timedelta(seconds=settings.access_token_ttl_seconds)
    payload = {
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "sub": str(user_id),
        "tenant_id": str(tenant_id),
        "device_id": device_id,
    }
    return jwt.encode(payload, _secret, algorithm="HS256"), int(exp.timestamp() * 1000)


def decode_access_token(token: str) -> dict:
    return jwt.decode(
        token,
        _secret,
        algorithms=["HS256"],
        audience=settings.jwt_audience,
        issuer=settings.jwt_issuer,
    )
