import html
from typing import Tuple, Optional
from sqlalchemy.orm import Session
from app.core.config import settings
from app.services.email_service import dispatch_smtp_email


def _app_base_url() -> str:
    return (settings.NEXT_PUBLIC_APP_URL or settings.SITE_URL or "http://localhost:3000").rstrip("/")


def _wrap_auth_email(title: str, preheader: str, body_html: str, cta_label: Optional[str] = None, cta_url: Optional[str] = None) -> str:
    cta_block = ""
    if cta_label and cta_url:
        cta_block = f"""
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:24px;">
                <tr>
                  <td style="border-radius:8px;background-color:#2563EB;">
                    <a href="{html.escape(cta_url, quote=True)}" target="_blank" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">{html.escape(cta_label)}</a>
                  </td>
                </tr>
              </table>"""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{html.escape(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#161616;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">{html.escape(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="padding:24px 32px;border-bottom:1px solid #E2E8F0;background-color:#FFFFFF;">
              <span style="font-size:20px;font-weight:700;color:#0F172A;letter-spacing:-0.02em;">PDFNext</span>
              <span style="display:inline-block;margin-left:8px;font-size:11px;font-weight:600;color:#2563EB;background-color:#EFF6FF;border:1px solid #BFDBFE;border-radius:999px;padding:2px 8px;vertical-align:middle;">Account</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              {body_html}
              {cta_block}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.6;color:#64748B;">
              <strong style="color:#0F172A;">PDFNext</strong> &middot; Your Documents. Smarter. Faster.<br />
              If you did not request this email, you can safely ignore it.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_verification_email(
    db: Session,
    recipient_email: str,
    name: Optional[str],
    raw_token: str,
) -> Tuple[bool, str, Optional[str]]:
    """Sends a branded PDFNext email verification link via configured SMTP."""
    verify_url = f"{_app_base_url()}/verify-email?token={raw_token}"
    display_name = html.escape((name or "there").strip() or "there")
    ttl_hours = settings.AUTH_VERIFY_EMAIL_TTL_HOURS

    subject = "Verify your PDFNext email address"
    body_html = f"""
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0F172A;">Verify your email address</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">
        Hi {display_name}, thanks for creating a PDFNext account. Please confirm your email address to verify your account and unlock full access.
      </p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
        This single-use link expires in {ttl_hours} hours. If the button does not work, copy and paste this URL into your browser:<br />
        <a href="{html.escape(verify_url, quote=True)}" style="color:#2563EB;word-break:break-all;">{html.escape(verify_url)}</a>
      </p>
    """
    html_body = _wrap_auth_email(
        title=subject,
        preheader="Confirm your email address to verify your PDFNext account.",
        body_html=body_html,
        cta_label="Verify email address",
        cta_url=verify_url,
    )
    text_body = (
        f"Hi {name or 'there'},\n\n"
        f"Please verify your PDFNext email address by visiting:\n{verify_url}\n\n"
        f"This link expires in {ttl_hours} hours and can only be used once.\n\n"
        "— PDFNext"
    )
    return dispatch_smtp_email(
        db=db,
        recipient_email=recipient_email,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        template_identifier="auth_email_verification",
    )


def send_password_reset_email(
    db: Session,
    recipient_email: str,
    name: Optional[str],
    raw_token: str,
) -> Tuple[bool, str, Optional[str]]:
    """Sends a branded PDFNext password reset link via configured SMTP."""
    reset_url = f"{_app_base_url()}/reset-password?token={raw_token}"
    display_name = html.escape((name or "there").strip() or "there")
    ttl_minutes = settings.AUTH_RESET_TOKEN_TTL_MINUTES

    subject = "Reset your PDFNext password"
    body_html = f"""
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0F172A;">Reset your password</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">
        Hi {display_name}, we received a request to reset the password for your PDFNext account. Click the button below to choose a new password.
      </p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
        This single-use link expires in {ttl_minutes} minutes. Once your password is updated, all existing sessions will be signed out.<br />
        <a href="{html.escape(reset_url, quote=True)}" style="color:#2563EB;word-break:break-all;">{html.escape(reset_url)}</a>
      </p>
    """
    html_body = _wrap_auth_email(
        title=subject,
        preheader="Reset the password for your PDFNext account.",
        body_html=body_html,
        cta_label="Reset password",
        cta_url=reset_url,
    )
    text_body = (
        f"Hi {name or 'there'},\n\n"
        f"Reset your PDFNext password by visiting:\n{reset_url}\n\n"
        f"This link expires in {ttl_minutes} minutes and can only be used once.\n\n"
        "— PDFNext"
    )
    return dispatch_smtp_email(
        db=db,
        recipient_email=recipient_email,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        template_identifier="auth_password_reset",
    )


def send_password_changed_email(
    db: Session,
    recipient_email: str,
    name: Optional[str],
) -> Tuple[bool, str, Optional[str]]:
    """Sends a security notice when a user's password is changed or reset."""
    display_name = html.escape((name or "there").strip() or "there")
    subject = "Your PDFNext password was changed"
    body_html = f"""
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0F172A;">Password updated</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">
        Hi {display_name}, the password for your PDFNext account was just changed.
      </p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
        If you made this change, no further action is needed. If you did not authorize this change, please contact support immediately.
      </p>
    """
    html_body = _wrap_auth_email(
        title=subject,
        preheader="Security notice: your PDFNext password was changed.",
        body_html=body_html,
        cta_label="Contact support",
        cta_url=f"{_app_base_url()}/contact",
    )
    text_body = (
        f"Hi {name or 'there'},\n\n"
        "The password for your PDFNext account was just changed.\n"
        "If you did not make this change, please contact support immediately.\n\n"
        "— PDFNext"
    )
    return dispatch_smtp_email(
        db=db,
        recipient_email=recipient_email,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        template_identifier="auth_password_changed",
    )


def send_admin_password_reset_email(
    db: Session,
    recipient_email: str,
    name: Optional[str],
    raw_token: str,
    ttl_minutes: int = 30,
) -> Tuple[bool, str, Optional[str]]:
    """Sends a branded PDFNext administrator password reset link via configured SMTP."""
    reset_url = f"{_app_base_url()}/admin/reset-password?token={raw_token}"
    display_name = html.escape((name or "Administrator").strip() or "Administrator")

    subject = "Reset your PDFNext Administrator password"
    body_html = f"""
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0F172A;">Administrator password reset</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">
        Hi {display_name}, a password reset was requested for your PDFNext Administration console account. Use the secure button below to choose a new password.
      </p>
      <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#475569;">
        This single-use link expires in <strong>{ttl_minutes} minutes</strong>. Completing the reset will revoke all active sessions and keep any configured two-factor authentication (TOTP) active.
      </p>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#64748B;">
        If you did not request this reset, you can safely ignore this email — your password and MFA settings remain unchanged.<br />
        <a href="{html.escape(reset_url, quote=True)}" style="color:#2563EB;word-break:break-all;">{html.escape(reset_url)}</a>
      </p>
    """
    html_body = _wrap_auth_email(
        title=subject,
        preheader="Single-use password reset link for PDFNext Administration.",
        body_html=body_html,
        cta_label="Reset admin password",
        cta_url=reset_url,
    )
    text_body = (
        f"Hi {name or 'Administrator'},\n\n"
        f"A password reset was requested for your PDFNext Administration account.\n"
        f"Reset your password by visiting:\n{reset_url}\n\n"
        f"This single-use link expires in {ttl_minutes} minutes.\n"
        "Completing the reset will sign out all existing sessions. Any configured TOTP 2FA remains active.\n\n"
        "If you did not request this reset, you can ignore this email.\n\n"
        "— PDFNext Security"
    )
    return dispatch_smtp_email(
        db=db,
        recipient_email=recipient_email,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        template_identifier="admin_password_reset",
    )


def send_admin_password_changed_email(
    db: Session,
    recipient_email: str,
    name: Optional[str],
) -> Tuple[bool, str, Optional[str]]:
    """Sends a security notice when an administrator password is reset."""
    display_name = html.escape((name or "Administrator").strip() or "Administrator")
    subject = "PDFNext Administrator password changed"
    body_html = f"""
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0F172A;">Administrator password updated</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">
        Hi {display_name}, the password for your PDFNext Administration account was just reset and all previous active sessions have been revoked.
      </p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
        Your two-factor authentication (TOTP) configuration was preserved. If you did not authorize this reset, rotate credentials immediately and review the Security Audit Log.
      </p>
    """
    html_body = _wrap_auth_email(
        title=subject,
        preheader="Security notice: your PDFNext Administrator password was reset.",
        body_html=body_html,
        cta_label="Open Admin Sign In",
        cta_url=f"{_app_base_url()}/admin/login",
    )
    text_body = (
        f"Hi {name or 'Administrator'},\n\n"
        "The password for your PDFNext Administration account was just reset and all active sessions were revoked.\n"
        "Your TOTP 2FA configuration was preserved.\n"
        "If you did not authorize this change, rotate credentials immediately.\n\n"
        "— PDFNext Security"
    )
    return dispatch_smtp_email(
        db=db,
        recipient_email=recipient_email,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        template_identifier="admin_password_changed",
    )
