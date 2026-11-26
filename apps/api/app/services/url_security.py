"""
SSRF-safe URL Validation & Webpage Fetcher
==========================================
Allows only public HTTP/HTTPS destinations, blocks loopback/private/link-local/
metadata IPs, and re-validates every redirect hop before connecting.
"""

import ipaddress
import socket
from typing import Tuple
from urllib.parse import urljoin, urlparse

import httpx

from app.services.pdf_engines import PdfEngineError

BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
    "metadata",
    "169.254.169.254",
    "0.0.0.0",
}

MAX_REDIRECTS = 5
MAX_RESPONSE_BYTES = 10 * 1024 * 1024  # 10 MB
REQUEST_TIMEOUT_SEC = 15.0


def _is_ip_blocked(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_public_http_url(raw_url: str) -> str:
    """
    Validates that a URL uses http/https, has no embedded credentials,
    and resolves exclusively to public routable IP addresses.
    """
    url = (raw_url or "").strip()
    parsed = urlparse(url)

    if parsed.scheme.lower() not in ("http", "https"):
        raise PdfEngineError("INVALID_URL", "Only http:// and https:// URLs are supported.")

    if parsed.username or parsed.password:
        raise PdfEngineError("INVALID_URL", "URLs with embedded credentials are not allowed.")

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise PdfEngineError("INVALID_URL", "URL must include a valid hostname.")

    if hostname in BLOCKED_HOSTNAMES or hostname.endswith((".local", ".internal", ".localhost")):
        raise PdfEngineError("BLOCKED_URL", "Access to internal or metadata hostnames is blocked.")

    # Direct IP literal check
    try:
        ipaddress.ip_address(hostname)
        if _is_ip_blocked(hostname):
            raise PdfEngineError("BLOCKED_URL", "Access to private or loopback IP addresses is blocked.")
    except ValueError:
        pass

    # DNS resolution check (rejects any private/loopback/link-local/metadata IP)
    try:
        addr_infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror:
        raise PdfEngineError("UNREACHABLE_URL", f"Could not resolve hostname: {hostname}")

    if not addr_infos:
        raise PdfEngineError("UNREACHABLE_URL", f"No DNS records found for: {hostname}")

    for info in addr_infos:
        ip_addr = info[4][0]
        if _is_ip_blocked(ip_addr):
            raise PdfEngineError(
                "BLOCKED_URL",
                "Target URL resolves to a restricted internal or private network address.",
            )

    return url


def fetch_public_webpage_html(raw_url: str) -> Tuple[str, str]:
    """
    Fetches a public webpage safely with manual redirect validation
    and strict size/timeout bounds. Returns (final_url, html_text).
    """
    current_url = validate_public_http_url(raw_url)

    with httpx.Client(timeout=REQUEST_TIMEOUT_SEC, follow_redirects=False) as client:
        for _ in range(MAX_REDIRECTS + 1):
            validate_public_http_url(current_url)
            try:
                resp = client.get(
                    current_url,
                    headers={"User-Agent": "PDFFlow-Renderer/1.0 (+https://pdfflow.com)"},
                )
            except httpx.TimeoutException:
                raise PdfEngineError("URL_TIMEOUT", "Webpage request timed out.")
            except httpx.RequestError:
                raise PdfEngineError("UNREACHABLE_URL", "Could not connect to the requested webpage.")

            if resp.is_redirect and resp.headers.get("location"):
                next_url = urljoin(current_url, resp.headers["location"])
                current_url = validate_public_http_url(next_url)
                continue

            if resp.status_code >= 400:
                raise PdfEngineError(
                    "URL_HTTP_ERROR",
                    f"Webpage returned HTTP status {resp.status_code}.",
                )

            content_type = (resp.headers.get("content-type") or "").lower()
            if content_type and not any(
                t in content_type for t in ("text/html", "application/xhtml+xml", "text/plain")
            ):
                raise PdfEngineError(
                    "UNSUPPORTED_CONTENT_TYPE",
                    "Target URL did not return an HTML webpage.",
                )

            if len(resp.content) > MAX_RESPONSE_BYTES:
                raise PdfEngineError(
                    "RESPONSE_TOO_LARGE",
                    "Webpage response exceeds maximum 10 MB limit.",
                )

            return current_url, resp.text

    raise PdfEngineError("TOO_MANY_REDIRECTS", "Webpage exceeded maximum redirect limit.")
