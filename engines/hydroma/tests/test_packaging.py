"""Packaging witness: the PEP 561 typing marker ships with the wheel.

EN-MASTER-001 finding (2026-12-08): engines/hydroma/hydroma/py.typed was
missing, so the scientific runtime never claimed PEP 561 inline types even
though the modules carry annotations. Two rows pin the marker and the
setuptools package-data wiring so a wheel rebuild cannot silently drop it.
"""

import tomllib
from pathlib import Path

PKG_DIR = Path(__file__).resolve().parents[1] / "hydroma"


def test_pep561_marker_exists() -> None:
    marker = PKG_DIR / "py.typed"
    assert marker.is_file(), "hydroma/py.typed must exist (PEP 561 inline-types claim)"


def test_pyproject_declares_package_data() -> None:
    pyproject = (PKG_DIR.parent / "pyproject.toml").read_text(encoding="utf-8")
    data = tomllib.loads(pyproject)
    entries = data["tool"]["setuptools"]["package-data"]["hydroma"]
    assert "py.typed" in entries, "setuptools package-data must ship py.typed"
