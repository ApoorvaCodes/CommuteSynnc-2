"""Per-request tenant context, propagated to the engine `begin` listener which
issues `SELECT set_config('app.tenant_id', ..., true)`. RLS policies on every
tenant-scoped table read the GUC and filter rows.

Three execution paths must populate the ContextVar:
  1. HTTP routes — TenantResolutionMiddleware (this file).
  2. arq tasks — the `with_tenant(tenant_id)` async-context-manager.
  3. Socket.IO handlers — `@with_tenant_from_session` in modules/realtime/sio.py.
"""

import contextvars
import uuid
from contextlib import asynccontextmanager

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.security import decode_access_token

_tenant: contextvars.ContextVar[uuid.UUID | None] = contextvars.ContextVar(
    "tenant_id", default=None
)


def current_tenant_id() -> uuid.UUID | None:
    return _tenant.get()


def set_tenant_id(tid: uuid.UUID | None):
    return _tenant.set(tid)


def reset_tenant_id(token) -> None:
    _tenant.reset(token)


@asynccontextmanager
async def with_tenant(tenant_id: uuid.UUID | None):
    token = set_tenant_id(tenant_id)
    try:
        yield
    finally:
        reset_tenant_id(token)


class TenantResolutionMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        token_set = None
        auth = request.headers.get("Authorization", "")
        if auth.lower().startswith("bearer "):
            try:
                claims = decode_access_token(auth.split(" ", 1)[1])
                request.state.claims = claims
                token_set = _tenant.set(uuid.UUID(claims["tenant_id"]))
            except Exception:
                # Don't fail here; route-level auth dep returns 401 with a clean code.
                pass
        try:
            return await call_next(request)
        finally:
            if token_set is not None:
                _tenant.reset(token_set)
