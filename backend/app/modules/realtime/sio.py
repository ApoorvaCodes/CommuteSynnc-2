"""Socket.IO server (mvp-fastapi.md §9). Mounted as a sibling of the FastAPI ASGI
app under /socket.io. Uses AsyncRedisManager so a `sio.emit(...)` on uvicorn worker
A reaches a client connected to worker B."""

import logging
import uuid

import socketio

from app.db import SessionLocal
from app.redis_client import get_redis
from app.security import decode_access_token
from app.settings import settings
from app.tenant_ctx import reset_tenant_id, set_tenant_id

logger = logging.getLogger(__name__)

mgr = socketio.AsyncRedisManager(settings.redis_url)
sio = socketio.AsyncServer(
    async_mode="asgi",
    client_manager=mgr,
    cors_allowed_origins="*",
    ping_interval=15,
    ping_timeout=30,
)


def with_tenant_from_session(handler):
    """Decorator: pulls tenant_id off the saved sio session and sets the ContextVar
    for the duration of the handler. Without this, RLS returns zero rows for every
    legitimate WS-initiated query because WS frames do not traverse the HTTP
    TenantResolutionMiddleware."""

    async def wrapper(sid, *args, **kwargs):
        sess = await sio.get_session(sid)
        token = None
        if sess and "tenant_id" in sess:
            token = set_tenant_id(uuid.UUID(sess["tenant_id"]))
        try:
            return await handler(sid, *args, **kwargs)
        finally:
            if token is not None:
                reset_tenant_id(token)

    wrapper.__name__ = handler.__name__
    return wrapper


@sio.event
async def connect(sid, environ, auth):
    token = (auth or {}).get("token")
    if not token:
        return False
    try:
        claims = decode_access_token(token)
    except Exception as e:
        logger.info("sio connect rejected: %s", e)
        return False

    user_id = claims["sub"]
    tenant_id = claims["tenant_id"]
    await sio.save_session(sid, {"user_id": user_id, "tenant_id": tenant_id})
    await sio.enter_room(sid, f"user:{user_id}")

    r = await get_redis()
    await r.setex(f"user:{user_id}:conn:{sid}", 300, "realtime")


@sio.event
async def disconnect(sid):
    sess = await sio.get_session(sid)
    if not sess:
        return
    try:
        r = await get_redis()
        await r.delete(f"user:{sess['user_id']}:conn:{sid}")
    except Exception:
        pass


@sio.event
@with_tenant_from_session
async def join_ride(sid, data):
    from app.modules.rides.service import user_belongs_to_ride

    sess = await sio.get_session(sid)
    if not sess:
        return {"ok": False, "code": "no_session"}

    ride_id = (data or {}).get("rideId")
    if not ride_id:
        return {"ok": False, "code": "missing_ride_id"}

    async with SessionLocal() as db:
        belongs = await user_belongs_to_ride(db, sess["user_id"], ride_id)
    if not belongs:
        return {"ok": False, "code": "forbidden"}

    await sio.enter_room(sid, f"ride:{ride_id}")
    return {"ok": True}


@sio.event
async def leave_ride(sid, data):
    ride_id = (data or {}).get("rideId")
    if ride_id:
        await sio.leave_room(sid, f"ride:{ride_id}")
    return {"ok": True}


@sio.event
@with_tenant_from_session
async def request_gap_fill(sid, data):
    """Client reconnected after a network blip. Replay buffered location points
    above lastSequence, or fall back to a snapshot if the Redis ring expired."""
    from app.modules.rides.service import get_ride_snapshot

    ride_id = (data or {}).get("rideId")
    last_seq = int((data or {}).get("lastSequence", 0))
    if not ride_id:
        return {"ok": False, "code": "missing_ride_id"}

    r = await get_redis()
    members = await r.zrangebyscore(
        f"ride:{ride_id}:locations", last_seq + 1, "+inf", withscores=True
    )
    if members:
        for raw, score in members:
            payload = raw.decode() if isinstance(raw, (bytes, bytearray)) else raw
            lat_s, lng_s, recorded = payload.split(",", 2)
            await sio.emit(
                "location:update",
                {
                    "rideId": ride_id,
                    "lat": float(lat_s),
                    "lng": float(lng_s),
                    "sequence": int(score),
                    "recordedAt": recorded,
                },
                to=sid,
            )
        return {"ok": True, "mode": "replay"}

    async with SessionLocal() as db:
        snapshot = await get_ride_snapshot(db, ride_id)
    await sio.emit("ride:snapshot", snapshot, to=sid)
    return {"ok": True, "mode": "snapshot"}


def build_socketio_asgi(fastapi_app, server):
    return socketio.ASGIApp(
        server, other_asgi_app=fastapi_app, socketio_path="/socket.io"
    )
