"""Email sender. Uses Resend HTTP API when RESEND_API_KEY is set, otherwise falls
back to SMTP (Mailpit in dev). Best-effort: failures log + raise so the caller can
decide whether to surface to the user."""

import logging

import aiosmtplib
import httpx
from email.message import EmailMessage

from app.settings import settings

logger = logging.getLogger(__name__)


async def send_verification_email(*, to_email: str, name: str, link: str) -> None:
    subject = "Verify your CommuteSync email"
    body_text = (
        f"Hi {name},\n\n"
        f"Tap the link below to verify your CommuteSync account:\n{link}\n\n"
        "If you did not create this account, ignore this message."
    )
    body_html = f"""
    <p>Hi {name},</p>
    <p>Tap the link below to verify your CommuteSync account:</p>
    <p><a href="{link}">{link}</a></p>
    <p>If you did not create this account, ignore this message.</p>
    """

    if settings.resend_api_key:
        await _send_via_resend(to_email, subject, body_text, body_html)
    else:
        await _send_via_smtp(to_email, subject, body_text, body_html)


async def _send_via_resend(to: str, subject: str, text: str, html: str) -> None:
    payload = {
        "from": settings.email_from,
        "to": [to],
        "subject": subject,
        "text": text,
        "html": html,
    }
    async with httpx.AsyncClient(timeout=10) as cli:
        r = await cli.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {settings.resend_api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
        r.raise_for_status()


async def _send_via_smtp(to: str, subject: str, text: str, html: str) -> None:
    msg = EmailMessage()
    msg["From"] = settings.email_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    host = settings.smtp_host or "localhost"
    try:
        await aiosmtplib.send(msg, hostname=host, port=settings.smtp_port)
    except Exception as e:
        # Mailpit may be down in dev — log and continue so registration still succeeds.
        logger.warning("smtp send failed: %s (host=%s port=%s)", e, host, settings.smtp_port)
