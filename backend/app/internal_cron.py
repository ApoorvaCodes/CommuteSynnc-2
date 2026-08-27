"""Internal cron endpoints invoked by GitHub Actions on a schedule.

Replaces the arq worker's nightly cron jobs:

  - POST /internal/cron/matching   -> daily 02:00 UTC -> run_nightly_matching()
  - POST /internal/cron/cleanup    -> daily 03:00 UTC -> run_nightly_cleanup()

Both endpoints require the `X-Internal-Token` header to match
`settings.internal_cron_token`. Set the same value as a GitHub Actions secret
(`INTERNAL_CRON_TOKEN`) and as a Render env var.
"""

import logging

from fastapi import APIRouter, Header, HTTPException, status

from app.settings import settings
from app.tasks.cleanup import run_nightly_cleanup
from app.tasks.matching_batch import run_nightly_matching

log = logging.getLogger(__name__)
router = APIRouter(prefix="/internal/cron", tags=["internal"])


def _check_token(token: str | None) -> None:
    if not token or token != settings.internal_cron_token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"code": "unauthorized"})


@router.post("/matching")
async def cron_matching(x_internal_token: str | None = Header(default=None)) -> dict:
    _check_token(x_internal_token)
    new_matches = await run_nightly_matching(None)
    log.info("cron/matching produced %s matches", new_matches)
    return {"ok": True, "newMatches": new_matches}


@router.post("/cleanup")
async def cron_cleanup(x_internal_token: str | None = Header(default=None)) -> dict:
    _check_token(x_internal_token)
    summary = await run_nightly_cleanup(None)
    log.info("cron/cleanup summary: %s", summary)
    return {"ok": True, **summary}
