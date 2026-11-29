"""Exec-worker registry contract (offline, stdlib-only).

Guards the stdin/stdout worker contract of `hydroma.exec_worker`:

- expected model versions come from the model modules themselves (single
  source of truth — a literal pin here drifted from water_balance 1.1.0 and
  broke every canonical /v1/hydroma/runs/:id/execute call);
- the canonical dotted ids declared by the model registry
  (`eco-nojin.hydroma.fao56-et0`, `eco-nojin.hydroma.water-balance`) are
  accepted as aliases of the short worker ids;
- unknown models and versions are refused; every successful envelope keeps
  the honest NOT_VALIDATED banner of the underlying model.

Run: pytest engines/hydroma/tests/test_exec_worker.py
"""

import io
import json
import sys
from unittest import mock

from hydroma import exec_worker
from hydroma.fao56_et0 import FAO56_ET0_MODEL
from hydroma.water_balance import WATER_BALANCE_MODEL

FAO56_INPUT = {
    "rn": 15.0,
    "t": 25.0,
    "u2": 2.0,
    "ea": 1.5,
}

# The worker boundary takes plain numbers (the model validate functions gate
# the raw request; quantity objects are normalized inside compute, not at the
# worker gate — same convention as the HTTP gateway inputs).
WATER_BALANCE_INPUT = {
    "precipitation": 120.0,
    "irrigation": 30.0,
    "runoff": 10.0,
    "evapotranspiration": 80.0,
    "periodDays": 7,
    "areaHa": 2.0,
}


def run_worker(request: dict) -> "tuple[int, dict]":
    out = io.StringIO()
    with mock.patch.object(sys, "stdin", io.StringIO(json.dumps(request))):
        with mock.patch.object(sys, "stdout", out):
            code = exec_worker.main()
    return code, json.loads(out.getvalue())


def test_worker_versions_match_the_model_modules():
    expected = {model_id: entry[0] for model_id, entry in exec_worker._MODELS.items()}
    assert expected == {
        "fao56_et0": FAO56_ET0_MODEL["version"],
        "water_balance": WATER_BALANCE_MODEL["version"],
    }


def test_short_ids_still_execute():
    code, response = run_worker({"model_id": "fao56_et0", "model_version": FAO56_ET0_MODEL["version"], "input": FAO56_INPUT, "run_id": "run-x"})
    assert code == 0
    assert response["ok"] is True
    assert response["result"]["result"]["et0_mm_per_day"] > 0
    assert response["result"]["model"]["scientific_status"] == "NOT_VALIDATED"


def test_canonical_dotted_ids_are_accepted():
    for dotted, short, model, payload in (
        (FAO56_ET0_MODEL["id"], "fao56_et0", FAO56_ET0_MODEL, FAO56_INPUT),
        (WATER_BALANCE_MODEL["id"], "water_balance", WATER_BALANCE_MODEL, WATER_BALANCE_INPUT),
    ):
        code, response = run_worker({"model_id": dotted, "model_version": model["version"], "input": payload, "run_id": "run-x"})
        assert code == 0, response
        assert response["ok"] is True
        assert response["result"]["model"]["id"] == model["id"]
        assert response["result"]["model"]["scientific_status"] == "NOT_VALIDATED"
        assert response["engineRunId"] == "run-x"


def test_water_balance_canonical_version_executes():
    # Regression: the worker pinned water_balance to 1.0.0 while the module
    # declared 1.1.0, so the canonical registry version was refused.
    code, response = run_worker({"model_id": "eco-nojin.hydroma.water-balance", "model_version": "1.1.0", "input": WATER_BALANCE_INPUT, "run_id": "run-y"})
    assert code == 0, response
    assert response["result"]["result"]["storageChangeMm"] == 60.0


def test_unknown_model_and_version_are_refused():
    code, response = run_worker({"model_id": "not_a_model", "model_version": "1.0.0", "input": {}})
    assert code == 2
    assert response["error"]["code"] == "unsupported_model"

    code, response = run_worker({"model_id": "fao56_et0", "model_version": "9.9.9", "input": FAO56_INPUT})
    assert code == 2
    assert response["error"]["code"] == "unsupported_version"


def test_invalid_model_input_is_refused():
    broken = dict(WATER_BALANCE_INPUT)
    broken.pop("irrigation")
    code, response = run_worker({"model_id": "water_balance", "model_version": WATER_BALANCE_MODEL["version"], "input": broken})
    assert code == 2
    assert response["error"]["code"] == "invalid_input"
