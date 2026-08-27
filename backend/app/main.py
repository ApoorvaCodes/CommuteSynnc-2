import asyncio
import logging
from contextlib import asynccontextmanager

import sentry_sdk
from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import ORJSONResponse
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration
from slowapi.errors import RateLimitExceeded
from sqlalchemy import text

from app.correlation import CorrelationIdMiddleware
from app.db import dispose_engine, engine
from app.errors import problem_details_handler
from app.idempotency import IdempotencyMiddleware
from app.internal_cron import router as internal_cron_router
from app.modules.identity.routes import router as identity_router
from app.modules.platform.routes import router as platform_router
from app.modules.realtime.routes import router as realtime_http_router
from app.modules.realtime.sio import build_socketio_asgi, sio
from app.modules.rides.routes import router as rides_router
from app.observability import configure_logging
from app.ratelimit import limiter, rate_limit_handler
from app.redis_client import close_redis, get_redis
from app.settings import settings
from app.tasks.outbox_dispatcher import _outbox_listener, _outbox_safety_poll
from app.tenant_ctx import TenantResolutionMiddleware

if settings.sentry_dsn:
    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        integrations=[FastApiIntegration(), StarletteIntegration()],
        traces_sample_rate=0.2,
        send_default_pii=False,
    )

configure_logging()


log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await get_redis()  # warm singleton

    # Force-import handler modules so @on(...) decorators run on the web process.
    # The previous architecture did this in the arq worker; now there is no worker.
    import app.modules.platform.handlers  # noqa: F401
    import app.modules.rides.handlers  # noqa: F401

    # Spawn the LISTEN/NOTIFY consumer + safety poll. Both stop on shutdown.
    stop_event = asyncio.Event()
    listener_task = asyncio.create_task(_outbox_listener(stop_event), name="outbox-listener")
    safety_task = asyncio.create_task(_outbox_safety_poll(stop_event), name="outbox-safety-poll")
    log.info("outbox listener + safety poll spawned")

    # Run the demo seed once on startup if requested. Idempotent (ON CONFLICT DO NOTHING).
    if settings.demo_seed:
        try:
            from app.tasks.seed_demo import seed_demo

            await seed_demo(None)
        except Exception:
            log.exception("demo seed failed; continuing")

    try:
        yield
    finally:
        stop_event.set()
        for t in (listener_task, safety_task):
            try:
                await asyncio.wait_for(t, timeout=5)
            except (asyncio.TimeoutError, asyncio.CancelledError):
                t.cancel()
        await dispose_engine()
        await close_redis()


app = FastAPI(
    title="CommuteSync",
    version="1.0.0",
    default_response_class=ORJSONResponse,
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
# Register HTTPException + RequestValidationError explicitly: FastAPI's built-in
# handlers run before any handler bound only to `Exception`, so the custom flattening
# in `problem_details_handler` would otherwise never fire for those.
app.add_exception_handler(HTTPException, problem_details_handler)
app.add_exception_handler(RequestValidationError, problem_details_handler)
app.add_exception_handler(Exception, problem_details_handler)

# Order matters
app.add_middleware(CorrelationIdMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "commutesync://",
        "http://localhost:8081",
        "http://localhost:19006",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(TenantResolutionMiddleware)
app.add_middleware(IdempotencyMiddleware)

app.include_router(identity_router)
app.include_router(rides_router)
app.include_router(platform_router)
app.include_router(realtime_http_router)
app.include_router(internal_cron_router)


@app.get("/health/live")
async def live():
    return {"status": "ok"}


@app.get("/health/ready")
async def ready():
    # AsyncConnection.execute is awaitable; exec_driver_sql on AsyncConnection is
    # sync and must NOT be awaited (would raise TypeError and fail Render's healthcheck).
    async with engine.connect() as c:
        await c.execute(text("select 1"))
    r = await get_redis()
    await r.ping()
    return {"status": "ok"}


@app.get("/health/startup")
async def startup_probe():
    return {"status": "ok"}


# Combined ASGI graph: FastAPI HTTP + Socket.IO under /socket.io. Single Render service.
asgi_app = build_socketio_asgi(app, sio)
