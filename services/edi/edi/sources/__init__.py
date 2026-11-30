"""Real-source acquisition adapters for EDI.

The EDI core is offline by default; this package adds **real, free, no-key**
third-party sources behind the same security policy (`edi.security.policy`)
and the same canonical data contract v1 (`edi.contracts.canonical`).

Every adapter:
- validates its target URL through the `SecurityPolicy` (HTTPS-only,
  domain allowlist, SSRF-safe IP resolution) *before* any byte is fetched;
- emits canonical records that pass `edi.contracts.canonical.validate_record`;
- travels with full provenance (source_url, raw sha256, adapter/transform
  versions, processing history, upstream sources);
- excludes variables it cannot map honestly, with an explicit per-variable
  reason — never invents parameters or units;
- keeps the scientific status of everything it touches `NOT_VALIDATED`.
"""

from .open_meteo import OPEN_METEO_ARCHIVE_SOURCE, OpenMeteoArchiveAdapter

__all__ = ["OPEN_METEO_ARCHIVE_SOURCE", "OpenMeteoArchiveAdapter"]
