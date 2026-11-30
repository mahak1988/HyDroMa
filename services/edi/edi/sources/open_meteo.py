"""Open-Meteo Historical Weather API adapter — the first REAL EDI source.

Connects EDI to a real reanalysis source: the Open-Meteo Historical Weather
API (`https://archive-api.open-meteo.com/v1/archive`), which serves the ERA5 /
ERA5-Land reanalysis (ECMWF / Copernicus). It is free, requires **no API key**,
is served over HTTPS and licensed CC BY 4.0 (attribution required; recorded in
the source descriptor and in every batch manifest).

Honesty rules (blueprint §16–18, §3.2):
- Only daily aggregates are requested (`timezone=UTC`) — the adapter performs
  **no aggregation, interpolation or timezone conversion** of its own; it maps
  the provider's daily values 1:1 into canonical v1 records.
- Variables that cannot be mapped into the API's environmental catalogue or
  the canonical contract are **excluded with an explicit reason**, not coerced.
- Every record carries `scientific_status: "NOT_VALIDATED"` and full
  provenance (raw response sha256, source URL, adapter/transform versions).
- The live fetch is gated by `SecurityPolicy.check_live_acquisition_gate()`
  (env-gated opt-in + security tests + provider authorization + owner
  approval). Tests inject a fake transport and stay fully offline.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any, Callable

from edi.contracts.canonical import CONTRACT_VERSION
from edi.errors import InvalidData, InvalidContract
from edi.security.policy import SecurityPolicy

ADAPTER_VERSION = "edi-open-meteo/1.0.0"
TRANSFORM_VERSION = "edi/1.0"
PROCESSING_VERSION = "edi-open-meteo-pipeline/1.0.0"

ARCHIVE_HOST = "archive-api.open-meteo.com"
ARCHIVE_PATH = "/v1/archive"

# The REAL source descriptor in the same vocabulary as the SourceRegistry
# (`edi/registry.py`): access is OPERATIONAL (public HTTPS, no key), evidence
# is DOCUMENTED (this adapter + its offline tests), authorization AUTHORIZED
# (free tier, no key; CC BY 4.0 attribution recorded below).
OPEN_METEO_ARCHIVE_SOURCE = {
    "source_id": "OPEN_METEO_ARCHIVE_ERA5_LAND",
    "provider": "Open-Meteo (ERA5 / ERA5-Land reanalysis, ECMWF / Copernicus)",
    "product": "Historical Weather API — daily aggregates",
    "access_status": "OPERATIONAL",
    "evidence_status": "DOCUMENTED",
    "authorization_status": "AUTHORIZED",
    "license": "CC BY 4.0 (Open-Meteo) / Copernius ERA5 licence — attribution required, recorded per batch",
    "allowed_domains": (ARCHIVE_HOST,),
    "source_type": "reanalysis",
    "variables": [
        "air_temperature",
        "precipitation",
        "relative_humidity",
        "solar_radiation",
    ],
    "excluded_variables": {
        "temperature_2m_max": "the environmental catalogue has no max_air_temperature parameter — excluded instead of inventing one",
        "temperature_2m_min": "the environmental catalogue has no min_air_temperature parameter — excluded instead of inventing one",
        "wind_speed_10m_mean": "HyDroMA canonical mapping requires wind at 2 m; ERA5 provides 10 m — awaiting owner anemometer data",
    },
}

# canonical variable -> (open-meteo daily field, unit, temporal_basis, measurement_height_m)
DAILY_VARIABLE_MAP = {
    "air_temperature": ("temperature_2m_mean", "degC", "daily_mean", 2.0),
    "precipitation": ("precipitation_sum", "mm", "daily_sum", None),
    "relative_humidity": ("relative_humidity_2m_mean", "%", "daily_mean", 2.0),
    "solar_radiation": ("shortwave_radiation_sum", "MJ/m2/day", "daily_sum", None),
}

# Transport contract: given a validated URL return (status, body_bytes,
# content_type). Tests inject a fake; production uses the urllib transport in
# `edi/sources/http_transport.py`.
Transport = Callable[[str], tuple[int, bytes, str]]


def _observation_id(*parts: Any) -> str:
    digest = hashlib.sha256("|".join(str(p) for p in parts).encode("utf-8")).hexdigest()
    return f"sha256:{digest[:32]}"


def _sha256_hex(data: bytes) -> str:
    return f"sha256:{hashlib.sha256(data).hexdigest()}"


def _iso_z(ts: datetime) -> str:
    return ts.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class OpenMeteoArchiveAdapter:
    """Fetch real daily reanalysis rows and map them to canonical v1 records."""

    source = OPEN_METEO_ARCHIVE_SOURCE

    def __init__(self, policy: SecurityPolicy, transport: Transport):
        self._policy = policy
        self._transport = transport

    def archive_url(self, latitude: float, longitude: float, start_date: str, end_date: str) -> str:
        """Build the archive URL and validate it through the security policy."""
        from urllib.parse import urlencode

        query = urlencode(
            {
                "latitude": f"{float(latitude):.6f}",
                "longitude": f"{float(longitude):.6f}",
                "start_date": start_date,
                "end_date": end_date,
                "daily": ",".join(
                    [field for field, _, _, _ in DAILY_VARIABLE_MAP.values()]
                    + list(self.source["excluded_variables"].keys())
                ),
                "timezone": "UTC",
                "wind_speed_unit": "ms",
            }
        )
        url = f"https://{ARCHIVE_HOST}{ARCHIVE_PATH}?{query}"
        # SSRF-safe: HTTPS-only, allowlist, resolve-and-check every IP before
        # any connection attempt.
        self._policy.validate_url(url)
        return url

    def fetch_raw(
        self, latitude: float, longitude: float, start_date: str, end_date: str
    ) -> dict[str, Any]:
        """Fetch the raw daily payload. Raises SecurityPolicyViolation when the
        live-acquisition gate is closed or the URL is not allowlisted."""
        self._policy.check_live_acquisition_gate()
        url = self.archive_url(latitude, longitude, start_date, end_date)
        status, body, content_type = self._transport(url)
        if status != 200:
            raise InvalidData(
                "archive fetch failed",
                {"status": status, "source_url": url},
            )
        if "json" not in (content_type or "").lower():
            raise InvalidData(
                "archive returned a non-JSON content type",
                {"content_type": content_type},
            )
        try:
            payload = json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise InvalidData("archive response is not valid JSON") from exc
        if "error" in payload and payload.get("error"):
            # Fail loudly with the provider's own reason — never guess.
            raise InvalidData(
                "archive reported an error",
                {"reason": payload.get("reason"), "source_url": url},
            )
        daily = payload.get("daily") or {}
        if not isinstance(daily.get("time"), list) or not daily["time"]:
            raise InvalidData("archive returned no daily rows")
        return {
            "payload": payload,
            "raw_sha256": _sha256_hex(body),
            "source_url": url,
            "retrieved_at": _iso_z(datetime.now(timezone.utc)),
        }

    def to_canonical_records(
        self,
        raw: dict[str, Any],
        *,
        latitude: float,
        longitude: float,
        elevation_m: float | None = None,
    ) -> list[dict[str, Any]]:
        """Map the raw daily payload to canonical v1 records (offline, pure)."""
        payload = raw["payload"]
        daily = payload["daily"]
        times: list[str] = list(daily["time"])
        provider_elevation = payload.get("elevation")
        sensor_elevation = (
            float(elevation_m)
            if elevation_m is not None
            else (float(provider_elevation) if isinstance(provider_elevation, (int, float)) else None)
        )
        records: list[dict[str, Any]] = []
        for index, day in enumerate(times):
            # Open-Meteo daily rows are the provider's UTC day; the canonical
            # timestamp is the day's start instant in UTC (hour_labeling=unknown,
            # temporal_resolution=P1D — the contract's daily convention).
            timestamp = f"{day}T00:00:00Z"
            parsed = datetime.fromisoformat(f"{day}T00:00:00+00:00")
            valid_from = _iso_z(parsed)
            valid_to = _iso_z(parsed + timedelta(days=1))
            for variable, (field, unit, basis, height) in DAILY_VARIABLE_MAP.items():
                series = daily.get(field)
                if not isinstance(series, list) or index >= len(series):
                    continue  # missing field for this row — never invented
                value = series[index]
                if value is None:
                    continue  # provider null (e.g. unreanalysed day) — skipped, not coerced
                if not isinstance(value, (int, float)) or isinstance(value, bool):
                    continue
                value = float(value)
                record = {
                    "contract_version": CONTRACT_VERSION,
                    "record_kind": "point_observation",
                    "observation_id": _observation_id(
                        self.source["source_id"], variable, timestamp, value, unit
                    ),
                    "source_id": self.source["source_id"],
                    "source_product": self.source["product"],
                    "source_type": "reanalysis",
                    "variable": variable,
                    "dataset_id": "open-meteo-archive-era5-land",
                    "dataset_version": "v1",
                    "value_encoding": "scalar",
                    "value": value,
                    "unit": unit,
                    "timestamp": timestamp,
                    "timezone": "UTC",
                    "hour_labeling": "unknown",
                    "hour_labeling_status": "NOT_APPLICABLE",
                    "hour_labeling_evidence": "provider daily aggregate row (timezone=UTC request)",
                    "temporal_resolution": "P1D",
                    "temporal_basis": basis,
                    "spatial_resolution": "point",
                    "geometry_crs": "EPSG:4326",
                    "geometry": {
                        "type": "Point",
                        "coordinates": [round(float(longitude), 6), round(float(latitude), 6)],
                    },
                    "grid": None,
                    "asset": None,
                    "spatial_support": {"type": "point", "radius_m": None, "area_m2": None},
                    "measurement_height_m": height,
                    "measurement_depth_m": None,
                    "sensor_elevation_m": sensor_elevation,
                    "elevation_datum": "provider_reported" if sensor_elevation is not None else None,
                    "quality_flag": "unchecked",
                    "uncertainty": None,
                    "provenance": {
                        "source_url": raw["source_url"],
                        "raw_file": f"open-meteo-archive_{raw['raw_sha256'].split(':')[1][:16]}.json",
                        "raw_sha256": raw["raw_sha256"],
                        "retrieved_at": raw["retrieved_at"],
                        "adapter_version": ADAPTER_VERSION,
                        "transform_version": TRANSFORM_VERSION,
                        "processing_history": [
                            "open_meteo_archive_fetch (https, allowlisted, gate-checked)",
                            "daily_row_to_canonical_v1_mapping (1:1, no aggregation/interpolation)",
                        ],
                        "dataset_version": "v1",
                        "upstream_sources": ["ERA5-Land", "ERA5"],
                    },
                    "retrieved_at": raw["retrieved_at"],
                    "valid_from": valid_from,
                    "valid_to": valid_to,
                    "stale": False,
                    "stale_since": None,
                    "alternate_of": None,
                    "selection_id": None,
                    "processing_version": PROCESSING_VERSION,
                    "scientific_status": "NOT_VALIDATED",
                }
                records.append(record)
        return records

    def exclusions(self) -> list[dict[str, str]]:
        return [
            {"variable": key, "reason": reason}
            for key, reason in self.source["excluded_variables"].items()
        ]

    def acquire(
        self,
        latitude: float,
        longitude: float,
        start_date: str,
        end_date: str,
        *,
        elevation_m: float | None = None,
    ) -> dict[str, Any]:
        """Fetch + map in one step; returns the canonical batch (records plus
        the exclusion manifest and dataset-level provenance)."""
        if start_date > end_date:
            raise InvalidContract("start_date must be on or before end_date")
        raw = self.fetch_raw(latitude, longitude, start_date, end_date)
        records = self.to_canonical_records(
            raw, latitude=latitude, longitude=longitude, elevation_m=elevation_m
        )
        return {
            "contract_version": CONTRACT_VERSION,
            "dataset_id": "open-meteo-archive-era5-land",
            "dataset_version": "v1",
            "source_id": self.source["source_id"],
            "source_product": self.source["product"],
            "source_type": self.source["source_type"],
            "license": self.source["license"],
            "retrieved_at": raw["retrieved_at"],
            "window": {"start_date": start_date, "end_date": end_date},
            "location": {"latitude": float(latitude), "longitude": float(longitude)},
            "record_count": len(records),
            "excluded": self.exclusions(),
            "notes": [
                "quality_flag=unchecked: raw reanalysis rows; no QC is claimed by this adapter",
                "wind excluded at 10 m: the HyDroMA canonical mapping requires 2 m",
                "all values scientific_status=NOT_VALIDATED; provenance travels per record",
            ],
            "records": records,
        }
