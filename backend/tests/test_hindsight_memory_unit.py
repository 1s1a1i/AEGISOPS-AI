"""Unit tests for backend.hindsight_memory (configuration, normalization, error mapping).

Note: These unit tests verify local validation, empty-memory handling, and
error translation. The real end-to-end Hindsight verification lives in
``backend/tests/test_hindsight_integration.py``.
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path
from types import SimpleNamespace

import aiohttp
import pytest
from hindsight_client_api.exceptions import ApiException, UnauthorizedException

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from hindsight_memory import (  # noqa: E402
    HindsightAPIError,
    HindsightAuthError,
    HindsightConfig,
    HindsightConfigError,
    HindsightConnectionError,
    HindsightIncidentMemory,
    HindsightTimeoutError,
    IncidentMemoryRecord,
    _build_recall_query,
    _build_retain_kwargs,
)


def test_config_requires_base_url(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    empty_env = tmp_path / ".env"
    empty_env.write_text("", encoding="utf-8")
    monkeypatch.delenv("HINDSIGHT_BASE_URL", raising=False)
    monkeypatch.delenv("HINDSIGHT_API_URL", raising=False)
    monkeypatch.delenv("HINDSIGHT_API_KEY", raising=False)

    with pytest.raises(HindsightConfigError, match="HINDSIGHT_BASE_URL"):
        HindsightConfig.from_env(env_file=empty_env)


def test_config_requires_api_key_for_hindsight_cloud(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text("HINDSIGHT_BASE_URL=https://api.hindsight.ai\n", encoding="utf-8")
    monkeypatch.delenv("HINDSIGHT_BASE_URL", raising=False)
    monkeypatch.delenv("HINDSIGHT_API_KEY", raising=False)

    with pytest.raises(HindsightConfigError, match="HINDSIGHT_API_KEY"):
        HindsightConfig.from_env(env_file=env_file)


def test_retain_payload_includes_all_investigation_fields() -> None:
    record = IncidentMemoryRecord(
        incident_id="INC-2026-001",
        title="Suspicious SSH Brute Force",
        severity="high",
        status="resolved",
        event_description="Multiple failed SSH logins followed by root session.",
        evidence=["/var/log/auth.log: 412 failed attempts", "sshd PID 9921"],
        iocs=["185.220.101.45", "svc-backup"],
        confirmed_root_cause="Weak password on legacy svc-backup account.",
        resolution="Blocked 185.220.101.45 and enforced SSH key-only auth.",
        analyst_feedback="Confirmed true positive; escalate similar bursts immediately.",
    )
    kwargs = _build_retain_kwargs(record, bank_id="aegisops-cyber-incidents")

    assert kwargs["bank_id"] == "aegisops-cyber-incidents"
    assert kwargs["document_id"] == "INC-2026-001"
    assert kwargs["metadata"]["incident_id"] == "INC-2026-001"
    assert "Confirmed Root Cause: Weak password on legacy svc-backup account." in kwargs["content"]
    assert "Resolution: Blocked 185.220.101.45" in kwargs["content"]
    assert "Analyst Feedback: Confirmed true positive" in kwargs["content"]
    assert {"text": "185.220.101.45", "type": "ioc"} in kwargs["entities"]


def test_retain_payload_supports_event_type_asset_observations_outcome() -> None:
    payload = {
        "incident_id": "INC-001",
        "event_type": "Suspicious Authentication",
        "asset": "SERVER-01",
        "observations": [
            "Repeated failed logins",
            "Unusual login location",
        ],
        "confirmed_root_cause": "Simulated credential compromise",
        "resolution": "Credential reset and account review",
        "outcome": "Resolved",
    }
    kwargs = _build_retain_kwargs(
        IncidentMemoryRecord(**payload), bank_id="aegisops-cyber-incidents"
    )

    assert kwargs["document_id"] == "INC-001"
    assert kwargs["metadata"]["asset"] == "SERVER-01"
    assert kwargs["metadata"]["status"] == "Resolved"
    assert "Suspicious Authentication" in kwargs["content"]
    assert "Repeated failed logins" in kwargs["content"]
    assert "Simulated credential compromise" in kwargs["content"]
    assert "Credential reset and account review" in kwargs["content"]
    assert {"text": "SERVER-01", "type": "asset"} in kwargs["entities"]


def test_recall_query_builds_from_incident_dict() -> None:
    query = _build_recall_query(
        {
            "incident_id": "INC-2026-002",
            "title": "SSH Login Anomaly",
            "event_description": "Burst of failed SSH logins on bastion-01.",
            "iocs": ["185.220.101.45"],
        }
    )
    assert "SSH Login Anomaly" in query
    assert "185.220.101.45" in query


class _FakeEmptyClient:
    def create_bank(self, **kwargs):
        return SimpleNamespace(bank_id=kwargs["bank_id"], mission=kwargs.get("reflect_mission"))

    def recall(self, **kwargs):
        return SimpleNamespace(results=[], entities={})

    def reflect(self, **kwargs):
        return SimpleNamespace(text="", based_on={}, structured_output=None)

    def close(self):
        return None


def test_empty_memory_responses_are_structured() -> None:
    cfg = HindsightConfig(base_url="http://localhost:8888", bank_id="test-bank")
    memory = HindsightIncidentMemory(cfg, client=_FakeEmptyClient())  # type: ignore[arg-type]

    recall_res = memory.recall_incidents("ransomware lateral movement")
    assert recall_res.empty is True
    assert recall_res.total_results == 0
    assert recall_res.incidents == []
    assert "No relevant historical incidents" in recall_res.prompt_context

    reflect_res = memory.reflect_on_incidents("How should we contain lateral movement?")
    assert reflect_res.empty is True
    assert reflect_res.based_on == []


class _FakeFailingClient:
    def __init__(self, exc: Exception) -> None:
        self._exc = exc

    def create_bank(self, **kwargs):
        raise self._exc

    def retain(self, **kwargs):
        raise self._exc

    def recall(self, **kwargs):
        raise self._exc

    def reflect(self, **kwargs):
        raise self._exc

    def close(self):
        return None


@pytest.mark.parametrize(
    ("exc", "expected_type"),
    [
        (UnauthorizedException(status=401, reason="Unauthorized"), HindsightAuthError),
        (ApiException(status=500, reason="Internal Server Error"), HindsightAPIError),
        (asyncio.TimeoutError(), HindsightTimeoutError),
        (aiohttp.ClientConnectionError("refused"), HindsightConnectionError),
    ],
)
def test_error_mapping(exc: Exception, expected_type: type[Exception]) -> None:
    cfg = HindsightConfig(base_url="http://localhost:8888", bank_id="test-bank")
    memory = HindsightIncidentMemory(cfg, client=_FakeFailingClient(exc))  # type: ignore[arg-type]

    with pytest.raises(expected_type):
        memory.recall_incidents("check error mapping")
