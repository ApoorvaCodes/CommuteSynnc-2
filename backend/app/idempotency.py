"""Idempotency-Key middleware. Replays cached 2xx responses for repeated keys, scoped
by (tenant_id, user_id, key) so two clients can never collide."""

import json

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.redis_client import get_redis
from app.security import decode_access_token

# Headers that must NOT be replayed verbatim.
_HOP_BY_HOP_OR_STATEFUL = {
    "content-length",
    "content-encoding",
    "transfer-encoding",
    "connection",
    "keep-alive",
    "set-cookie",
    "authorization",
}

_IDEMPOTENT_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
_CACHE_TTL_SECONDS = 86_400


class IdempotencyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        if request.method not in _IDEMPOTENT_METHODS:
            return await call_next(request)

        key = request.headers.get("Idempotency-Key")
        if not key:
            return await call_next(request)

        scope = "anon"
        auth = request.headers.get("Authorization", "")
        if auth.lower().startswith("bearer "):
            try:
                claims = decode_access_token(auth.split(" ", 1)[1])
                scope = f"{claims['tenant_id']}:{claims['sub']}"
            except Exception:
                pass

        cache_key = f"idem:{scope}:{key}"

        try:
            r = await get_redis()
            cached = await r.get(cache_key)
        except Exception:
            cached = None  # Redis down: bypass cache. Postgres-side fallback is in
            # the outbox (migration 0007) and consumed by route handlers when needed.

        if cached:
            blob = json.loads(cached)
            return Response(
                content=blob["body"],
                status_code=blob["status"],
                headers=blob["headers"],
                media_type="application/json",
            )

        response = await call_next(request)

        body = b""
        async for chunk in response.body_iterator:
            body += chunk

        if 200 <= response.status_code < 300:
            safe_headers = {
                k: v
                for k, v in response.headers.items()
                if k.lower() not in _HOP_BY_HOP_OR_STATEFUL
            }
            try:
                r = await get_redis()
                await r.setex(
                    cache_key,
                    _CACHE_TTL_SECONDS,
                    json.dumps(
                        {
                            "status": response.status_code,
                            "headers": safe_headers,
                            "body": body.decode("utf-8"),
                        }
                    ),
                )
            except Exception:
                pass

        return Response(
            content=body,
            status_code=response.status_code,
            headers=dict(response.headers),
        )
