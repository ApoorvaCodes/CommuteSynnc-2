"""Maps integration. Google Places primary, Mappls fallback. Mappls token is cached
in Redis with a 23h TTL (the API issues 24h tokens — refresh slightly early)."""

import logging
from typing import Any

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from app.redis_client import get_redis
from app.settings import settings

logger = logging.getLogger(__name__)


def _normalize_google(p: dict[str, Any]) -> dict[str, Any]:
    pred = p.get("placePrediction", {})
    return {
        "id": pred.get("placeId"),
        "text": pred.get("text", {}).get("text"),
        "structured": pred.get("structuredFormat"),
        "source": "google",
    }


def _normalize_mappls(p: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": p.get("eLoc"),
        "text": p.get("placeName") or p.get("placeAddress"),
        "structured": {
            "main": p.get("placeName"),
            "secondary": p.get("placeAddress"),
        },
        "source": "mappls",
    }


class GeocodingService:
    def __init__(self) -> None:
        self._client = httpx.AsyncClient(timeout=10)

    async def aclose(self) -> None:
        await self._client.aclose()

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=0.1, max=1))
    async def autocomplete(self, q: str) -> list[dict[str, Any]]:
        if not q.strip():
            return []
        try:
            return await self._google_autocomplete(q)
        except Exception as e:
            logger.warning("google autocomplete failed, falling back: %s", e)
            return await self._mappls_autocomplete(q)

    async def _google_autocomplete(self, q: str) -> list[dict[str, Any]]:
        if not settings.google_maps_server_key:
            raise RuntimeError("google_maps_server_key not set")
        r = await self._client.post(
            "https://places.googleapis.com/v1/places:autocomplete",
            headers={
                "X-Goog-Api-Key": settings.google_maps_server_key,
                "X-Goog-FieldMask": "suggestions.placePrediction",
                "Content-Type": "application/json",
            },
            json={"input": q, "regionCode": "in"},
        )
        r.raise_for_status()
        return [_normalize_google(p) for p in r.json().get("suggestions", [])][:5]

    async def _mappls_autocomplete(self, q: str) -> list[dict[str, Any]]:
        if not (settings.mappls_client_id and settings.mappls_client_secret):
            return []
        token = await self._mappls_token()
        r = await self._client.get(
            "https://atlas.mappls.com/api/places/search/json",
            headers={"Authorization": f"Bearer {token}"},
            params={"query": q, "region": "IND"},
        )
        r.raise_for_status()
        return [_normalize_mappls(p) for p in r.json().get("suggestedLocations", [])][:5]

    async def _mappls_token(self) -> str:
        red = await get_redis()
        cached = await red.get("mappls:token")
        if cached:
            return cached.decode() if isinstance(cached, (bytes, bytearray)) else cached
        resp = await self._client.post(
            "https://outpost.mappls.com/api/security/oauth/token",
            data={
                "grant_type": "client_credentials",
                "client_id": settings.mappls_client_id,
                "client_secret": settings.mappls_client_secret,
            },
        )
        resp.raise_for_status()
        token = resp.json()["access_token"]
        await red.setex("mappls:token", 23 * 3600, token)
        return token

    async def place_details(self, place_id: str) -> dict[str, Any] | None:
        """Resolve a place ID to lat/lng + formatted address using Google Places."""
        if not settings.google_maps_server_key:
            logger.warning("google_maps_server_key not set — cannot resolve place details")
            return None
        try:
            r = await self._client.get(
                f"https://places.googleapis.com/v1/places/{place_id}",
                headers={
                    "X-Goog-Api-Key": settings.google_maps_server_key,
                    "X-Goog-FieldMask": "location,formattedAddress,displayName",
                },
            )
            r.raise_for_status()
            data = r.json()
            loc = data.get("location", {})
            return {
                "latitude": loc.get("latitude", 0.0),
                "longitude": loc.get("longitude", 0.0),
                "address": data.get("formattedAddress", ""),
                "shortName": data.get("displayName", {}).get("text", ""),
            }
        except Exception as e:
            logger.warning("place details failed for %s: %s", place_id, e)
            return None
