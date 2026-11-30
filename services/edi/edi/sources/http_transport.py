"""HTTPS transport for real-source adapters (stdlib only, policy-enforced).

Production transport for `edi/sources/*` adapters. It reuses the exact rules
of `SecurityPolicy` (HTTPS-only, domain allowlist, SSRF-safe IP resolution,
size cap, content-type allowlist) and adds a bounded redirect follower that
re-validates every hop through the policy before following it.
"""

from __future__ import annotations

import json
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener

from edi.errors import SecurityPolicyViolation
from edi.security.policy import SecurityPolicy

DEFAULT_MAX_BYTES = 8 * 1024 * 1024  # 8 MiB — daily JSON payloads are far smaller
DEFAULT_TIMEOUT_S = 60


class _NoFollowRedirectHandler(HTTPRedirectHandler):
    """Disables urllib's automatic redirect following.

    Returning ``None`` makes OpenerDirector raise the 3xx as an HTTPError, so
    the bounded loop below can validate every hop through the policy first.
    """

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001
        return None


def build_urllib_transport(
    policy: SecurityPolicy,
    *,
    timeout_s: int = DEFAULT_TIMEOUT_S,
    max_bytes: int = DEFAULT_MAX_BYTES,
    allowed_content_types: tuple[str, ...] = ("application/json",),
) -> Callable[[str], tuple[int, bytes, str]]:
    """Return a transport closure: validated URL -> (status, body, content_type)."""

    def transport(url: str) -> tuple[int, bytes, str]:
        policy.validate_url(url)
        current: str = url
        redirects_left = policy.max_redirects
        opener = build_opener(_NoFollowRedirectHandler())

        for _ in range(policy.max_redirects + 1):
            request = Request(current, headers={"user-agent": "eco-nojin-edi/1.0"})  # noqa: S310 — scheme re-validated by policy
            try:
                response = opener.open(request, timeout=timeout_s)
            except HTTPError as exc:
                if exc.code in (301, 302, 307, 308):
                    exc.close()
                    location = exc.headers.get("Location")
                    if not location:
                        raise SecurityPolicyViolation("redirect without Location header") from exc
                    current = urljoin(current, location)
                    redirects_left -= 1
                    if redirects_left < 0:
                        raise SecurityPolicyViolation("too many redirects") from exc
                    policy.validate_redirect(current, url)
                    continue
                raise
            except URLError as exc:
                raise SecurityPolicyViolation(
                    "connection failed", {"reason": str(exc.reason)}
                ) from exc
            with response:
                status = int(response.status)
                content_type = response.headers.get("content-type", "") or ""
                if status != 200:
                    raise SecurityPolicyViolation("non-200 response", {"status": status})
                base_type = content_type.split(";")[0].strip().lower()
                if allowed_content_types and base_type not in allowed_content_types:
                    raise SecurityPolicyViolation(
                        "content type is not allowed", {"content_type": base_type}
                    )
                body = response.read(max_bytes + 1)
                if len(body) > max_bytes:
                    raise SecurityPolicyViolation("payload exceeds max size")
                return status, body, content_type
        raise SecurityPolicyViolation("too many redirects")

    return transport


def fetch_json(url: str, policy: SecurityPolicy, **kwargs: Any) -> Any:
    """One-shot validated JSON fetch helper (uses the urllib transport)."""
    status, body, _ = build_urllib_transport(policy, **kwargs)(url)
    if status != 200:
        raise SecurityPolicyViolation("non-200 response", {"status": status})
    try:
        return json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        parsed = urlparse(url)
        raise SecurityPolicyViolation(
            "response is not valid JSON", {"host": parsed.hostname}
        ) from exc
