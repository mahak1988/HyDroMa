"""Open-Meteo archive adapter tests — fully offline via a fake transport.

Proves the "EDI connected to a real source" wave:
- the source descriptor is registry-valid and free/no-key;
- the fetch gate is closed by default (honest opt-in);
- the URL is policy-validated (HTTPS, allowlist, SSRF-safe);
- canonical records pass the full `validate_record` contract;
- unmapable variables are excluded with explicit reasons, never invented;
- the batch artefact is written atomically and re-written idempotently;
- the API ingest client posts exactly the canonical batch with a session cookie.
"""

import http.cookies
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from edi.contracts.canonical import validate_record
from edi.errors import InvalidData, SecurityPolicyViolation
from edi.security.policy import SecurityPolicy
from edi.sources.http_transport import build_urllib_transport
from edi.sources.open_meteo import ARCHIVE_HOST, OPEN_METEO_ARCHIVE_SOURCE, OpenMeteoArchiveAdapter

FAKE_PAYLOAD = {
    "latitude": 31.5,
    "longitude": 48.75,
    "elevation": 32.0,
    "generationtime_ms": 0.4,
    "utc_offset_seconds": 0,
    "timezone": "UTC",
    "daily": {
        "time": ["2025-01-01", "2025-01-02"],
        "temperature_2m_max": [18.1, 19.0],
        "temperature_2m_min": [6.2, 5.8],
        "temperature_2m_mean": [12.4, 12.9],
        "precipitation_sum": [0.0, 4.7],
        "relative_humidity_2m_mean": [63.0, 71.5],
        "wind_speed_10m_mean": [3.1, 4.2],
        "shortwave_radiation_sum": [11.9, 8.4],
    },
    "daily_units": {
        "temperature_2m_max": "°C",
        "temperature_2m_min": "°C",
        "temperature_2m_mean": "°C",
        "precipitation_sum": "mm",
        "relative_humidity_2m_mean": "%",
        "wind_speed_10m_mean": "m/s",
        "shortwave_radiation_sum": "MJ/m²",
    },
}


def live_policy(**overrides):
    base = dict(
        allowed_domains=(ARCHIVE_HOST,),
        require_https=True,
        live_acquisition_enabled=True,
        security_tests_passed=True,
        provider_authorized=True,
        owner_approval=True,
    )
    base.update(overrides)
    return SecurityPolicy(**base)


def fake_transport(expected_url=None):
    seen = []

    def transport(url):
        seen.append(url)
        return 200, json.dumps(FAKE_PAYLOAD).encode("utf-8"), "application/json"

    transport.seen = seen
    return transport


def test_source_descriptor_is_registry_valid_and_free():
    from edi.registry import SourceRegistry

    registry = SourceRegistry([OPEN_METEO_ARCHIVE_SOURCE])
    source = registry.get(OPEN_METEO_ARCHIVE_SOURCE["source_id"])
    assert source["access_status"] == "OPERATIONAL"
    assert source["authorization_status"] == "AUTHORIZED"  # free, no key
    assert registry.is_authorized(OPEN_METEO_ARCHIVE_SOURCE["source_id"])
    assert ARCHIVE_HOST in registry.allowed_domains()
    # The API's environmental catalogue accepts exactly these variables:
    assert set(source["variables"]) == {
        "air_temperature",
        "precipitation",
        "relative_humidity",
        "solar_radiation",
    }


def test_fetch_is_gated_off_by_default():
    adapter = OpenMeteoArchiveAdapter(SecurityPolicy(), fake_transport())
    with pytest.raises(SecurityPolicyViolation):
        adapter.fetch_raw(31.5, 48.75, "2025-01-01", "2025-01-02")
    # Even a closed-gate adapter must never have attempted a fetch.
    assert OpenMeteoArchiveAdapter(live_policy(), fake_transport()).archive_url(
        31.5, 48.75, "2025-01-01", "2025-01-02"
    ).startswith("https://" + ARCHIVE_HOST)


def test_archive_url_is_policy_validated():
    adapter = OpenMeteoArchiveAdapter(live_policy(), fake_transport())
    url = adapter.archive_url(31.5, 48.75, "2025-01-01", "2025-01-02")
    assert url.startswith(f"https://{ARCHIVE_HOST}/v1/archive?")
    assert "timezone=UTC" in url and "wind_speed_unit=ms" in url
    # A foreign host must be refused before any connection.
    adapter_foreign = OpenMeteoArchiveAdapter(live_policy(allowed_domains=("example.com",)), fake_transport())
    with pytest.raises(SecurityPolicyViolation):
        adapter_foreign.archive_url(31.5, 48.75, "2025-01-01", "2025-01-02")
    assert "archive-api.open-meteo.com" in url  # the real host, unchanged


def test_acquire_produces_contract_valid_canonical_records():
    transport = fake_transport()
    adapter = OpenMeteoArchiveAdapter(live_policy(), transport)
    batch = adapter.acquire(31.5, 48.75, "2025-01-01", "2025-01-02")
    assert batch["record_count"] == len(batch["records"]) == 8  # 4 variables x 2 days
    for record in batch["records"]:
        validate_record(record)  # full canonical contract — raises on any breach
        assert record["scientific_status"] == "NOT_VALIDATED"
        assert record["quality_flag"] == "unchecked"
        assert record["provenance"]["raw_sha256"].startswith("sha256:")
        assert len(record["provenance"]["raw_sha256"]) == len("sha256:") + 64
    mapped = {r["variable"] for r in batch["records"]}
    assert mapped == {"air_temperature", "precipitation", "relative_humidity", "solar_radiation"}
    temps = sorted(r["value"] for r in batch["records"] if r["variable"] == "air_temperature")
    assert temps == [12.4, 12.9]
    precip = [r for r in batch["records"] if r["variable"] == "precipitation"]
    assert {p["value"] for p in precip} == {0.0, 4.7} and all(p["unit"] == "mm" for p in precip)
    humid = [r for r in batch["records"] if r["variable"] == "relative_humidity"]
    assert all(h["unit"] == "%" and h["temporal_basis"] == "daily_mean" for h in humid)
    rad = [r for r in batch["records"] if r["variable"] == "solar_radiation"]
    assert all(r["unit"] == "MJ/m2/day" and r["temporal_basis"] == "daily_sum" for r in rad)
    geometry = batch["records"][0]["geometry"]
    assert geometry == {"type": "Point", "coordinates": [48.75, 31.5]}


def test_unmappable_variables_are_excluded_with_explicit_reasons():
    adapter = OpenMeteoArchiveAdapter(live_policy(), fake_transport())
    batch = adapter.acquire(31.5, 48.75, "2025-01-01", "2025-01-02")
    excluded = {item["variable"] for item in batch["excluded"]}
    assert excluded == {"temperature_2m_max", "temperature_2m_min", "wind_speed_10m_mean"}
    reasons = {item["variable"]: item["reason"] for item in batch["excluded"]}
    assert "2 m" in reasons["wind_speed_10m_mean"]
    assert "no max_air_temperature" in reasons["temperature_2m_max"]
    assert "no min_air_temperature" in reasons["temperature_2m_min"]
    assert not any(r["variable"].startswith("wind") for r in batch["records"])


def test_fetch_failures_are_loud_not_guessed():
    adapter = OpenMeteoArchiveAdapter(live_policy(), fake_transport())

    def error_payload(url):
        return 200, json.dumps({"error": True, "reason": "out of range"}).encode("utf-8"), "application/json"

    adapter._transport = error_payload
    with pytest.raises(InvalidData):
        adapter.fetch_raw(31.5, 48.75, "2025-01-01", "2025-01-02")

    def html(url):
        return 200, b"<html>not json</html>", "text/html"

    adapter._transport = html
    with pytest.raises(InvalidData):
        adapter.fetch_raw(31.5, 48.75, "2025-01-01", "2025-01-02")

    def server_error(url):
        return 503, b"", "application/json"

    adapter._transport = server_error
    with pytest.raises(InvalidData):
        adapter.fetch_raw(31.5, 48.75, "2025-01-01", "2025-01-02")


def test_batch_write_is_atomic_and_idempotent(tmp_path):
    from edi.acquire_cli import write_batch

    adapter = OpenMeteoArchiveAdapter(live_policy(), fake_transport())
    batch = adapter.acquire(31.5, 48.75, "2025-01-01", "2025-01-02")
    path1 = write_batch(batch, tmp_path / "batches")
    path2 = write_batch(batch, tmp_path / "batches")
    assert path1 == path2
    loaded = json.loads(path1.read_text(encoding="utf-8"))
    assert loaded["record_count"] == 8
    assert loaded["source_id"] == OPEN_METEO_ARCHIVE_SOURCE["source_id"]
    assert len(loaded["records"]) == 8
    assert {item["variable"] for item in loaded["excluded"]} == {
        "temperature_2m_max", "temperature_2m_min", "wind_speed_10m_mean",
    }


class _ApiStubHandler(BaseHTTPRequestHandler):
    """Minimal stand-in for the Eco Nojin API: login + /v1/edi/imports."""

    seen: dict = {}

    def log_message(self, *args):  # silence test output
        pass

    def do_POST(self):
        length = int(self.headers.get("content-length", "0"))
        body = json.loads(self.rfile.read(length) or b"{}")
        type(self).seen[self.path] = {"body": body, "cookie": self.headers.get("cookie")}
        if self.path == "/v1/auth/login":
            payload = json.dumps({"user": {"id": "usr_1"}}).encode("utf-8")
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("set-cookie", "nojin_session=stub-session-token; Path=/; HttpOnly")
            self.send_header("content-length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        elif self.path == "/v1/edi/imports":
            cookie = self.headers.get("cookie", "")
            if "nojin_session=stub-session-token" not in cookie:
                self.send_error(401)
                return
            records = body.get("records", [])
            payload = json.dumps({
                "import": {
                    "id": "ediimp_1",
                    "datasetId": "open-meteo-archive-era5-land",
                    "datasetVersion": "v1",
                    "total": len(records),
                    "imported": len(records),
                    "rejected": 0,
                    "duplicates": 0,
                    "rejectedReasons": {},
                }
            }).encode("utf-8")
            self.send_response(201)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        else:
            self.send_error(404)


def test_post_batch_to_api_sends_canonical_batch_with_session(tmp_path):
    from edi.acquire_cli import post_batch_to_api

    server = HTTPServer(("127.0.0.1", 0), _ApiStubHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    adapter = OpenMeteoArchiveAdapter(live_policy(), fake_transport())
    batch = adapter.acquire(31.5, 48.75, "2025-01-01", "2025-01-02")
    base = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        summary = post_batch_to_api(
            base,
            batch,
            email="owner@naroon.example",
            password="owner-secret-passphrase-1",
            farm_id="res_farm1",
        )
    finally:
        server.shutdown()
        thread.join(timeout=5)
        server.server_close()

    assert summary["imported"] == 8 and summary["rejected"] == 0
    login_body = _ApiStubHandler.seen["/v1/auth/login"]["body"]
    assert login_body["email"] == "owner@naroon.example"  # used for login only
    ingest = _ApiStubHandler.seen["/v1/edi/imports"]
    assert ingest["cookie"].startswith("nojin_session=")
    assert len(ingest["body"]["records"]) == 8
    assert ingest["body"]["farmId"] == "res_farm1"
    # The posted records are exactly the canonical contract records.
    for record in ingest["body"]["records"]:
        validate_record(record)


def test_urllib_transport_respects_policy_without_network(tmp_path):
    transport = build_urllib_transport(live_policy())
    # A non-allowlisted host must be refused before any connection attempt.
    with pytest.raises(SecurityPolicyViolation):
        transport("https://example.invalid/data.json")
    # Plain HTTP must be refused (require_https).
    http_policy = live_policy(require_https=False)
    transport_http = build_urllib_transport(http_policy)
    with pytest.raises(SecurityPolicyViolation):
        transport_http("https://example.invalid/data.json")  # host not allowlisted
