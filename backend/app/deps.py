from typing import Annotated, AsyncIterator

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import SessionLocal
from app.security import decode_access_token


async def get_db() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session


DbDep = Annotated[AsyncSession, Depends(get_db)]


async def get_current_claims(
    authorization: Annotated[str | None, Header()] = None,
) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "missing_bearer_token")
    token = authorization.split(" ", 1)[1]
    try:
        return decode_access_token(token)
    except Exception:
        # Collapse PyJWT errors to 401 so the mobile interceptor refreshes-and-retries
        # instead of seeing opaque 500s.
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_token")


ClaimsDep = Annotated[dict, Depends(get_current_claims)]
