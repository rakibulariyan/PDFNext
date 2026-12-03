import html
import re
from typing import Dict, List, Set, Tuple
from sqlalchemy.orm import Session
from app.models.email_template import EmailTemplate

ALLOWED_TEMPLATE_VARIABLES: Set[str] = {
    "customer_name",
    "customer_email",
    "ticket_number",
    "subject",
    "inquiry_type",
    "message",
    "related_tool",
    "submission_date",
    "admin_name",
    "reply_message",
    "ticket_status",
    "support_email",
    "site_name",
    "site_url",
}

MULTILINE_HTML_VARIABLES: Set[str] = {"message", "reply_message"}
TOKEN_PATTERN = re.compile(r"\{\{\s*([a-zA-Z0-9_]+)\s*\}\}")


def extract_template_variables(content: str) -> List[str]:
    return sorted(set(TOKEN_PATTERN.findall(content or "")))


def find_unknown_variables(*parts: str) -> List[str]:
    found: Set[str] = set()
    for part in parts:
        for var in extract_template_variables(part):
            if var not in ALLOWED_TEMPLATE_VARIABLES:
                found.add(var)
    return sorted(found)


def render_safe_template(
    subject_tpl: str,
    html_tpl: str,
    text_tpl: str,
    variables: Dict[str, str],
) -> Tuple[str, str, str]:
    """
    Safely renders subject, HTML body, and plain-text body using an explicit
    allowlist of variables. Never executes arbitrary code. Escapes HTML in
    user-provided values to prevent HTML injection.
    """
    def _replace_plain(match: re.Match) -> str:
        key = match.group(1)
        if key not in ALLOWED_TEMPLATE_VARIABLES:
            return ""
        return str(variables.get(key, "") or "")

    def _replace_html(match: re.Match) -> str:
        key = match.group(1)
        if key not in ALLOWED_TEMPLATE_VARIABLES:
            return ""
        raw = str(variables.get(key, "") or "")
        escaped = html.escape(raw, quote=True)
        if key in MULTILINE_HTML_VARIABLES:
            escaped = escaped.replace("\r\n", "\n").replace("\n", "<br />")
        return escaped

    rendered_subject = TOKEN_PATTERN.sub(_replace_plain, subject_tpl)
    rendered_html = TOKEN_PATTERN.sub(_replace_html, html_tpl)
    rendered_text = TOKEN_PATTERN.sub(_replace_plain, text_tpl)
    return rendered_subject, rendered_html, rendered_text


def _wrap_html_layout(title: str, preheader: str, body_html: str, cta_label: str, cta_url: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#161616;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">{preheader}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="padding:24px 32px;border-bottom:1px solid #E2E8F0;background-color:#FFFFFF;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="display:inline-block;font-size:20px;font-weight:700;color:#0F172A;letter-spacing:-0.02em;">PDFNext</span>
                    <span style="display:inline-block;margin-left:8px;font-size:11px;font-weight:600;color:#2563EB;background-color:#EFF6FF;border:1px solid #BFDBFE;border-radius:999px;padding:2px 8px;vertical-align:middle;">Support</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              {body_html}
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:28px;">
                <tr>
                  <td style="border-radius:8px;background-color:#2563EB;">
                    <a href="{cta_url}" target="_blank" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">{cta_label}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.6;color:#64748B;">
              <strong style="color:#0F172A;">{{{{site_name}}}}</strong> Â· Developed by Barak Websoft<br />
              Need more help? Visit <a href="{{{{site_url}}}}/contact" style="color:#2563EB;text-decoration:none;">{{{{site_url}}}}/contact</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


DEFAULT_TEMPLATES = [
    {
        "name": "Contact Form â€“ User Confirmation",
        "identifier": "contact_user_confirmation",
        "subject": "[{{ticket_number}}] We received your message: {{subject}}",
        "html_body": _wrap_html_layout(
            title="Support Request Received",
            preheader="Your support ticket {{ticket_number}} has been created.",
            body_html="""
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#0F172A;">Thanks for reaching out, {{customer_name}}</h1>
              <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#475569;">
                We have received your inquiry and logged it under ticket <strong style="color:#2563EB;">{{ticket_number}}</strong>. Our team will review your message and respond as soon as possible.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:16px;margin-bottom:20px;">
                <tr>
                  <td style="font-size:13px;line-height:1.7;color:#334155;">
                    <div><strong>Ticket Number:</strong> {{ticket_number}}</div>
                    <div><strong>Subject:</strong> {{subject}}</div>
                    <div><strong>Inquiry Type:</strong> {{inquiry_type}}</div>
                    <div><strong>Related Tool:</strong> {{related_tool}}</div>
                    <div><strong>Submitted:</strong> {{submission_date}}</div>
                  </td>
                </tr>
              </table>
              <div style="font-size:13px;font-weight:600;color:#0F172A;margin-bottom:6px;">Your Message</div>
              <div style="font-size:14px;line-height:1.6;color:#334155;background-color:#FFFFFF;border-left:3px solid #2563EB;padding:10px 14px;">
                {{message}}
              </div>
            """,
            cta_label="Explore PDFNext Tools",
            cta_url="{{site_url}}",
        ),
        "text_body": (
            "Hi {{customer_name}},\n\n"
            "Thank you for contacting {{site_name}}. Your message has been received.\n\n"
            "Ticket Number: {{ticket_number}}\n"
            "Subject: {{subject}}\n"
            "Inquiry Type: {{inquiry_type}}\n"
            "Related Tool: {{related_tool}}\n"
            "Submitted: {{submission_date}}\n\n"
            "Your Message:\n{{message}}\n\n"
            "â€” {{site_name}} Support\n{{site_url}}"
        ),
    },
    {
        "name": "Contact Form â€“ Admin Notification",
        "identifier": "contact_admin_notification",
        "subject": "[New Ticket {{ticket_number}}] {{inquiry_type}}: {{subject}}",
        "html_body": _wrap_html_layout(
            title="New Support Ticket",
            preheader="New {{inquiry_type}} from {{customer_name}} ({{ticket_number}}).",
            body_html="""
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#0F172A;">New Contact Submission</h1>
              <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:#475569;">
                A new support inquiry has been submitted on {{site_name}}.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:16px;margin-bottom:20px;">
                <tr>
                  <td style="font-size:13px;line-height:1.7;color:#334155;">
                    <div><strong>Ticket:</strong> {{ticket_number}}</div>
                    <div><strong>From:</strong> {{customer_name}} ({{customer_email}})</div>
                    <div><strong>Inquiry Type:</strong> {{inquiry_type}}</div>
                    <div><strong>Related Tool:</strong> {{related_tool}}</div>
                    <div><strong>Subject:</strong> {{subject}}</div>
                    <div><strong>Submitted:</strong> {{submission_date}}</div>
                  </td>
                </tr>
              </table>
              <div style="font-size:13px;font-weight:600;color:#0F172A;margin-bottom:6px;">Message</div>
              <div style="font-size:14px;line-height:1.6;color:#334155;background-color:#FFFFFF;border-left:3px solid #2563EB;padding:10px 14px;">
                {{message}}
              </div>
            """,
            cta_label="Open Admin Support Panel",
            cta_url="{{site_url}}/admin",
        ),
        "text_body": (
            "New Support Ticket: {{ticket_number}}\n\n"
            "From: {{customer_name}} ({{customer_email}})\n"
            "Inquiry Type: {{inquiry_type}}\n"
            "Related Tool: {{related_tool}}\n"
            "Subject: {{subject}}\n"
            "Submitted: {{submission_date}}\n\n"
            "Message:\n{{message}}\n\n"
            "Manage in Admin Panel: {{site_url}}/admin"
        ),
    },
    {
        "name": "Support Reply â€“ User Notification",
        "identifier": "support_reply_user",
        "subject": "Re: [{{ticket_number}}] {{subject}}",
        "html_body": _wrap_html_layout(
            title="Support Reply",
            preheader="New reply on ticket {{ticket_number}} from {{site_name}}.",
            body_html="""
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#0F172A;">Reply to your support ticket</h1>
              <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#475569;">
                Hi {{customer_name}}, {{admin_name}} from {{site_name}} Support replied to ticket <strong style="color:#2563EB;">{{ticket_number}}</strong>:
              </p>
              <div style="font-size:14px;line-height:1.65;color:#161616;background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #2563EB;border-radius:8px;padding:16px;margin-bottom:20px;">
                {{reply_message}}
              </div>
              <p style="margin:0;font-size:13px;color:#64748B;">
                <strong>Current Ticket Status:</strong> {{ticket_status}}
              </p>
            """,
            cta_label="Visit PDFNext",
            cta_url="{{site_url}}",
        ),
        "text_body": (
            "Hi {{customer_name}},\n\n"
            "{{admin_name}} from {{site_name}} Support replied to your ticket {{ticket_number}} ({{subject}}):\n\n"
            "{{reply_message}}\n\n"
            "Current Status: {{ticket_status}}\n\n"
            "â€” {{site_name}} Support\n{{site_url}}"
        ),
    },
    {
        "name": "Ticket Status Updated",
        "identifier": "ticket_status_updated",
        "subject": "[{{ticket_number}}] Ticket status updated to {{ticket_status}}",
        "html_body": _wrap_html_layout(
            title="Ticket Status Updated",
            preheader="Your ticket {{ticket_number}} is now {{ticket_status}}.",
            body_html="""
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#0F172A;">Ticket Status Updated</h1>
              <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:#475569;">
                Hi {{customer_name}}, the status of your support ticket <strong style="color:#2563EB;">{{ticket_number}}</strong> ({{subject}}) has been updated.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:16px;">
                <tr>
                  <td style="font-size:14px;color:#334155;">
                    <strong>New Status:</strong> <span style="color:#2563EB;font-weight:700;">{{ticket_status}}</span>
                  </td>
                </tr>
              </table>
            """,
            cta_label="Visit PDFNext",
            cta_url="{{site_url}}",
        ),
        "text_body": (
            "Hi {{customer_name}},\n\n"
            "The status of your ticket {{ticket_number}} ({{subject}}) has been updated to: {{ticket_status}}.\n\n"
            "â€” {{site_name}} Support\n{{site_url}}"
        ),
    },
    {
        "name": "Ticket Resolved Notification",
        "identifier": "ticket_resolved",
        "subject": "[{{ticket_number}}] Your support ticket has been resolved",
        "html_body": _wrap_html_layout(
            title="Ticket Resolved",
            preheader="Your ticket {{ticket_number}} has been marked as resolved.",
            body_html="""
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#0F172A;">Your ticket has been resolved</h1>
              <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:#475569;">
                Hi {{customer_name}}, your support ticket <strong style="color:#2563EB;">{{ticket_number}}</strong> regarding <strong>{{subject}}</strong> has been marked as <strong>Resolved</strong>.
              </p>
              <p style="margin:0;font-size:14px;line-height:1.6;color:#64748B;">
                If you still need assistance, feel free to submit a follow-up message via our Contact page referencing your ticket number.
              </p>
            """,
            cta_label="Contact Support Again",
            cta_url="{{site_url}}/contact",
        ),
        "text_body": (
            "Hi {{customer_name}},\n\n"
            "Your support ticket {{ticket_number}} ({{subject}}) has been marked as Resolved.\n\n"
            "If you still need help, please reach out at {{site_url}}/contact and reference {{ticket_number}}.\n\n"
            "â€” {{site_name}} Support"
        ),
    },
]


def ensure_default_email_templates(db: Session) -> None:
    """Seeds the 5 default email templates if they do not exist."""
    existing_identifiers = {
        row[0] for row in db.query(EmailTemplate.identifier).all()
    }
    added = False
    for tpl_data in DEFAULT_TEMPLATES:
        if tpl_data["identifier"] not in existing_identifiers:
            db.add(EmailTemplate(**tpl_data, is_active=True))
            added = True
    if added:
        db.commit()
