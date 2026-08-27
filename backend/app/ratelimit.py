from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.requests import Request
from starlette.responses import JSONResponse

limiter = Limiter(key_func=get_remote_address)


def per_user_key(request: Request) -> str:
    """Per-user keyer for `@limiter.limit(..., key_func=per_user_key)`.
    Falls back to IP for unauthenticated routes."""
    claims = getattr(request.state, "claims", None)
    if claims:
        return f"u:{claims['tenant_id']}:{claims['sub']}"
    return get_remote_address(request)


async def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    return JSONResponse(
        status_code=429,
        content={
            "code": "rate_limited",
            "message": "Too many requests. Try again shortly.",
        },
        headers={"Retry-After": "60"},
    )
