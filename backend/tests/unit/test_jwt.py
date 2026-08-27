"""JWT issue + decode round-trip. Also verifies the HS256 minimum-key-length
guard fires when JWT_SIGNING_KEY_B64 is too short."""

import base64
import importlib
import os
import uuid

import pytest


def test_issue_and_decode_round_trip() -> None:
    from app.security import decode_access_token, issue_access_token

    user_id = uuid.uuid4()
    tenant_id = uuid.uuid4()
    token, exp_ms = issue_access_token(
        user_id=user_id, tenant_id=tenant_id, device_id="dev-1"
    )
    claims = decode_access_token(token)
    assert claims["sub"] == str(user_id)
    assert claims["tenant_id"] == str(tenant_id)
    assert claims["device_id"] == "dev-1"
    assert exp_ms > 0


def test_short_key_raises_at_module_init(tmp_path, monkeypatch) -> None:
    # 16-byte key (128 bits) — too short for HS256.
    short = base64.b64encode(b"\x00" * 16).decode()
    monkeypatch.setenv("JWT_SIGNING_KEY_B64", short)

    import app.security as sec

    with pytest.raises(RuntimeError, match=">= 32 bytes"):
        importlib.reload(sec)

    # Restore module state so other tests in the run see a healthy module.
    valid = base64.b64encode(b"\x00" * 32).decode()
    monkeypatch.setenv("JWT_SIGNING_KEY_B64", valid)
    importlib.reload(sec)
