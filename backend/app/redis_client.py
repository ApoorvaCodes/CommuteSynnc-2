from typing import Optional

import redis.asyncio as aioredis

from app.settings import settings

_client: Optional[aioredis.Redis] = None


async def get_redis() -> aioredis.Redis:
    global _client
    if _client is None:
        _client = aioredis.from_url(
            settings.redis_url,
            decode_responses=False,
            health_check_interval=30,
        )
    return _client


async def close_redis() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


async def throttle_ok(r: aioredis.Redis, key: str, *, window_seconds: int) -> bool:
    """SET key NX EX <window>. True if the key was newly set (caller may proceed),
    False if the key already exists (caller should drop the work)."""
    return bool(await r.set(key, "1", nx=True, ex=window_seconds))
