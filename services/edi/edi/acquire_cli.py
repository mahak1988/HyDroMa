"""Real-source acquisition pipeline: fetch -> canonical batch -> API ingest.

This module is the **EDI → API → database** integration point for real
third-party data (owner directive 2026-12-02, "اتصال EDI به منبع واقعی"):

1. an adapter fetches REAL data through the security policy and produces a
   canonical v1 batch (`OpenMeteoArchiveAdapter.acquire`);
2. `write_batch` persists the batch atomically as JSON (audit artefact, with
   the exclusion manifest and full provenance);
3. `post_batch_to_api` optionally pushes the batch to the Eco Nojin API
   `POST /v1/edi/imports`, which stores honest, unit-canonicalised
   environmental observations in the organisation's database — where the
   Dataset Builder and the platform UI (EnvData module) read them.

Credentials never enter code or logs: the API login reads EDI_API_EMAIL /
EDI_API_PASSWORD from the environment and errors out without them.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener

from edi.errors import EDIError
from edi.sources.http_transport import DEFAULT_TIMEOUT_S


class ApiIngestError(EDIError):
    code = "API_INGEST_ERROR"


def write_batch(batch: dict[str, Any], out_dir: str | Path) -> Path:
    """Persist a canonical batch atomically; returns the written path."""
    from edi.storage.atomic import atomic_write_json

    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    slug = f"{batch.get('source_id', 'source')}_{batch.get('dataset_version', 'v1')}"
    window = batch.get("window") or {}
    name = f"{slug}_{window.get('start_date', 'na')}_{window.get('end_date', 'na')}.json"
    atomic_write_json(out_dir / name, batch)
    return out_dir / name


def post_batch_to_api(
    api_base: str,
    batch: dict[str, Any],
    *,
    email: str,
    password: str,
    farm_id: str | None = None,
    project_id: str | None = None,
    timeout_s: int = DEFAULT_TIMEOUT_S,
) -> dict[str, Any]:
    """Login to the Eco Nojin API and POST the canonical batch to /v1/edi/imports.

    Credentials are read by the caller from the environment, used only for the
    session cookie and never printed, logged or persisted.
    """
    base = api_base.rstrip("/")
    opener = build_opener()

    login = Request(  # noqa: S310 — api_base is owner-supplied, https expected
        f"{base}/v1/auth/login",
        data=json.dumps({"email": email, "password": password}).encode("utf-8"),
        headers={"content-type": "application/json"},
        method="POST",
    )
    try:
        with opener.open(login, timeout=timeout_s) as response:
            if response.status != 200:
                raise ApiIngestError("api login failed", {"status": response.status})
            set_cookie = response.headers.get("set-cookie", "")
    except HTTPError as exc:
        raise ApiIngestError("api login failed", {"status": exc.code}) from exc
    except URLError as exc:
        raise ApiIngestError("api unreachable", {"reason": str(exc.reason)}) from exc
    cookie = set_cookie.split(";")[0].strip()
    if not cookie:
        raise ApiIngestError("api login returned no session cookie")

    payload: dict[str, Any] = {"records": batch.get("records", [])}
    if farm_id:
        payload["farmId"] = farm_id
    if project_id:
        payload["projectId"] = project_id
    ingest = Request(  # noqa: S310 — api_base is owner-supplied
        f"{base}/v1/edi/imports",
        data=json.dumps(payload).encode("utf-8"),
        headers={"content-type": "application/json", "cookie": cookie},
        method="POST",
    )
    try:
        with opener.open(ingest, timeout=timeout_s) as response:
            body = response.read()
            status = response.status
    except HTTPError as exc:
        detail = ""
        try:
            detail = exc.read().decode("utf-8", errors="replace")[:400]
        except Exception:  # noqa: BLE001 — keep the error report small
            pass
        raise ApiIngestError("api import failed", {"status": exc.code, "detail": detail}) from exc
    except URLError as exc:
        raise ApiIngestError("api unreachable", {"reason": str(exc.reason)}) from exc
    if status != 201:
        raise ApiIngestError("api import failed", {"status": status})
    try:
        result = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ApiIngestError("api import returned an unreadable response") from exc
    return result.get("import", result)


def _env_flag(env: dict[str, str], name: str) -> bool:
    return env.get(name, "0") == "1"


def gate_policy_from_env(env: dict[str, str]):
    """Build a live-acquisition SecurityPolicy from environment flags.

    The four honesty gates of `SecurityPolicy.check_live_acquisition_gate()`
    map to: EDI_LIVE_ACQUISITION, EDI_SECURITY_TESTS_PASSED,
    EDI_PROVIDER_AUTHORIZED, EDI_OWNER_APPROVAL — all default OFF. The domain
    allowlist comes from EDI_ALLOWED_DOMAINS (comma-separated).
    """
    from edi.security.policy import SecurityPolicy

    domains = tuple(
        item.strip() for item in env.get("EDI_ALLOWED_DOMAINS", "").split(",") if item.strip()
    )
    return SecurityPolicy(
        allowed_domains=domains,
        require_https=env.get("EDI_REQUIRE_HTTPS", "1") != "0",
        max_redirects=int(env.get("EDI_MAX_REDIRECTS", "3")),
        live_acquisition_enabled=_env_flag(env, "EDI_LIVE_ACQUISITION"),
        security_tests_passed=_env_flag(env, "EDI_SECURITY_TESTS_PASSED"),
        provider_authorized=_env_flag(env, "EDI_PROVIDER_AUTHORIZED"),
        owner_approval=_env_flag(env, "EDI_OWNER_APPROVAL"),
    )


def summarize(batch: dict[str, Any], *, api_import: dict[str, Any] | None = None) -> str:
    """Secret-free, human-readable run summary."""
    lines = [
        "EDI real-source acquisition complete (scientific_status: NOT_VALIDATED)",
        f"  source   : {batch.get('source_id')} — {batch.get('source_product')}",
        f"  window   : {batch.get('window', {}).get('start_date')} .. {batch.get('window', {}).get('end_date')}",
        f"  records  : {batch.get('record_count')} canonical v1 rows (quality_flag=unchecked)",
    ]
    for item in batch.get("excluded", []):
        lines.append(f"  excluded : {item['variable']} — {item['reason']}")
    for note in batch.get("notes", []):
        lines.append(f"  note     : {note}")
    if api_import is not None:
        lines += [
            "  api      : POST /v1/edi/imports accepted the batch",
            f"             dataset {api_import.get('datasetId')}@{api_import.get('datasetVersion')} "
            f"imported={api_import.get('imported')} rejected={api_import.get('rejected')} "
            f"duplicates={api_import.get('duplicates')}",
        ]
        reasons = api_import.get("rejectedReasons") or {}
        for code, count in sorted(reasons.items()):
            lines.append(f"             rejected[{code}] = {count}")
    return "\n".join(lines)


def _main(argv: list[str] | None = None) -> int:  # pragma: no cover — thin CLI shell
    import argparse
    import os
    import sys

    from edi.errors import EDIError
    from edi.sources.http_transport import build_urllib_transport
    from edi.sources.open_meteo import OpenMeteoArchiveAdapter

    parser = argparse.ArgumentParser(
        prog="python -m edi.acquire_cli",
        description="Acquire REAL daily environmental data via EDI and optionally ingest it into the Eco Nojin API.",
    )
    parser.add_argument("--lat", type=float, required=True, help="latitude (decimal degrees)")
    parser.add_argument("--lon", type=float, required=True, help="longitude (decimal degrees)")
    parser.add_argument("--start", required=True, help="start date YYYY-MM-DD")
    parser.add_argument("--end", required=True, help="end date YYYY-MM-DD")
    parser.add_argument("--elevation", type=float, default=None, help="site elevation (m), optional")
    parser.add_argument("--data-dir", default="data/edi-batches", help="where to write the canonical batch JSON")
    parser.add_argument("--post-to", default=None, help="Eco Nojin API base URL (e.g. http://127.0.0.1:8000) — ingest after fetch")
    parser.add_argument("--farm-id", default=None, help="optional farmId for the API import context")
    parser.add_argument("--project-id", default=None, help="optional projectId for the API import context")
    parser.add_argument("--no-write", action="store_true", help="skip writing the batch JSON artefact")
    args = parser.parse_args(argv)

    env = os.environ
    policy = gate_policy_from_env(env)
    adapter = OpenMeteoArchiveAdapter(policy, build_urllib_transport(policy))
    try:
        batch = adapter.acquire(
            args.lat, args.lon, args.start, args.end, elevation_m=args.elevation
        )
    except EDIError as error:
        print(f"acquisition refused: [{error.code}] {error.message}")
        for key, value in error.details.items():
            print(f"  {key}: {value}")
        if error.code == "SECURITY_POLICY_VIOLATION":
            print(
                "hint: the live gate needs EDI_LIVE_ACQUISITION=1 plus "
                "EDI_SECURITY_TESTS_PASSED=1, EDI_PROVIDER_AUTHORIZED=1, "
                "EDI_OWNER_APPROVAL=1 and an EDI_ALLOWED_DOMAINS allowlist entry."
            )
        return 1

    if not args.no_write:
        path = write_batch(batch, args.data_dir)
        print(f"  batch    : {path}")

    api_import = None
    if args.post_to:
        email = env.get("EDI_API_EMAIL", "")
        password = env.get("EDI_API_PASSWORD", "")
        if not email or not password:
            print("api ingest skipped: set EDI_API_EMAIL and EDI_API_PASSWORD to enable it")
        else:
            try:
                api_import = post_batch_to_api(
                    args.post_to,
                    batch,
                    email=email,
                    password=password,
                    farm_id=args.farm_id,
                    project_id=args.project_id,
                )
            except EDIError as error:
                print(f"api ingest failed: [{error.code}] {error.message}")
                for key, value in error.details.items():
                    print(f"  {key}: {value}")
                return 1

    print(summarize(batch, api_import=api_import))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(_main())
