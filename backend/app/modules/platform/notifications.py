"""FCM HTTP v1 client. No firebase-admin SDK in the request path — we mint a
service-account access token via google-auth and call the REST API directly.

`Credentials.refresh()` is a blocking HTTPS call, so it MUST be run via
`asyncio.to_thread` from the async path or it stalls the event loop when the
access token expires (~once per hour)."""

import asyncio
import base64
import json
import logging
from typing import Any, Optional

import httpx
from google.auth.transport.requests import Request as GReq
from google.oauth2.service_account import Credentials

from app.settings import settings

logger = logging.getLogger(__name__)

_creds: Optional[Credentials] = None


def _refresh_credentials_sync() -> Credentials:
    global _creds
    if _creds is None:
        if not settings.fcm_service_account_json_b64:
            raise RuntimeError("FCM_SERVICE_ACCOUNT_JSON_B64 not set")
        info = json.loads(base64.b64decode(settings.fcm_service_account_json_b64))
        _creds = Credentials.from_service_account_info(
            info, scopes=["https://www.googleapis.com/auth/firebase.messaging"]
        )
    if not _creds.valid:
        _creds.refresh(GReq())
    return _creds


async def _credentials() -> Credentials:
    return await asyncio.to_thread(_refresh_credentials_sync)


async def send_fcm(token: str, title: str, body: str, data: dict[str, Any] | None = None) -> bool:
    """Send a single FCM message. Returns True on success, False on any failure
    (logged). The dispatcher continues over remaining tokens regardless."""
    if not settings.fcm_service_account_json_b64:
        logger.debug("FCM disabled (no credentials); would send title=%r", title)
        return False
    try:
        creds = await _credentials()
        project_id = creds.project_id
        payload = {
            "message": {
                "token": token,
                "notification": {"title": title, "body": body},
                "data": {k: str(v) for k, v in (data or {}).items()},
            }
        }
        async with httpx.AsyncClient(timeout=10) as cli:
            r = await cli.post(
                f"https://fcm.googleapis.com/v1/projects/{project_id}/messages:send",
                headers={
                    "Authorization": f"Bearer {creds.token}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            r.raise_for_status()
        return True
    except Exception as e:
        logger.warning("FCM send failed: %s", e)
        return False
