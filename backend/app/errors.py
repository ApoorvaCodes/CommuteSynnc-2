"""Flatten FastAPI's `{"detail": {...}}` envelope to `{"code", "message", "serverState"?}`
so the mobile axios interceptor reads `err.response.data.code` directly. This is the
"Option A" path called out in mvp-fastapi.md §16."""

import logging

from fastapi.exceptions import HTTPException, RequestValidationError
from fastapi.responses import JSONResponse
from starlette.requests import Request

logger = logging.getLogger(__name__)


async def problem_details_handler(request: Request, exc: Exception) -> JSONResponse:
    if isinstance(exc, HTTPException):
        d = exc.detail if isinstance(exc.detail, dict) else {"message": str(exc.detail)}
        body: dict = {
            "code": d.get("code", "http_error"),
            "message": d.get("message", "Request failed"),
        }
        if "serverState" in d:
            body["serverState"] = d["serverState"]
        return JSONResponse(status_code=exc.status_code, content=body)

    if isinstance(exc, RequestValidationError):
        return JSONResponse(
            status_code=422,
            content={
                "code": "validation_error",
                "message": "Request validation failed",
                "errors": exc.errors(),
            },
        )

    logger.exception("unhandled exception", exc_info=exc)
    return JSONResponse(
        status_code=500,
        content={"code": "internal", "message": "Internal server error"},
    )
