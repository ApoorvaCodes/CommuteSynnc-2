"""Lightweight in-process event registry. The outbox dispatcher (§12.2) calls
`dispatch(event_type, payload)`; module `handlers.py` files register via `@on(...)`
at import time. Worker boot imports those modules so the registry is populated
before the first dispatch."""

from collections import defaultdict
from typing import Awaitable, Callable

Handler = Callable[[dict], Awaitable[None]]

_handlers: dict[str, list[Handler]] = defaultdict(list)


def on(event_type: str):
    def deco(fn: Handler) -> Handler:
        _handlers[event_type].append(fn)
        return fn

    return deco


async def dispatch(event_type: str, payload: dict) -> None:
    for h in _handlers.get(event_type, []):
        await h(payload)


def registered_event_types() -> list[str]:
    return sorted(_handlers.keys())
