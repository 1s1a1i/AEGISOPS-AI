"""Comprehensive tests for AEGISOPS AI FastAPI backend endpoints and Groq/Hindsight logic."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import ConfigError, Settings  # noqa: E402
from hindsight_memory import (  # noqa: E402
    HindsightTimeoutError,
    RecalledIncidentItem,
    RecallIncidentsResult,
    ReflectIncidentsResult,
    ReflectSupportingFact,
    RetainIncidentResult,
)
from incident_analyzer import AnalyzerOutputError, GroqIncidentAnalyzer  # noqa: E402
from main import create_app  # noqa: E402
from response_engine import ResponseEngine, SQLiteIncidentStore  # noqa: E402
from schemas import IncidentAnalyzeRequest  # noqa: E402


def test_settings_redacts_secrets_and_validates_groq_key(tmp_path: Path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text(
        "GROQ_API_KEY=gsk_super_secret_value\n"
        "HINDSIGHT_BASE_URL=https://api.hindsight.ai\n"
        "HINDSIGHT_API_KEY=hs_super_secret_value\n",
        encoding="utf-8",
    )
    settings = Settings.from_env(env_file=env_file)
    rendered = repr(settings)
    assert "gsk_super_secret_value" not in rendered
    assert "hs_super_secret_value" not in rendered
    assert settings.require_groq_api_key() == "gsk_super_secret_value"


def test_settings_missing_groq_key_raises(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text("HINDSIGHT_BASE_URL=http://localhost:8888\n", encoding="utf-8")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)

    settings = Settings.from_env(env_file=env_file)
    with pytest.raises(ConfigError, match="GROQ_API_KEY"):
        settings.require_groq_api_key()


class _FakeGroqCompletions:
    def __init__(self, content: str) -> None:
        self._content = content

    async def create(self, **kwargs):
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content=self._content))]
        )


class _FakeAsyncGroq:
    def __init__(self, content: str) -> None:
        self.chat = SimpleNamespace(completions=_FakeGroqCompletions(content))

    async def close(self) -> None:
        return None


def _sample_groq_json(
    *,
    historical_matches: list[dict] | None = None,
    similarities: list[str] | None = None,
    recurring: bool = True,
) -> str:
    return json.dumps(
        {
            "incident_summary": "Repeated SSH login failures followed by an anomalous session on SERVER-01.",
            "event_classification": {
                "title": "SSH Brute Force on SERVER-01",
                "category": "Suspicious Authentication",
                "affected_assets": ["SERVER-01"],
                "extracted_iocs": ["198.51.100.44"],
                "suspicious_observations": [
                    "120 failed password attempts from external IP 198.51.100.44"
                ],
                "mitre_techniques": ["T1110 - Brute Force"],
                "ai_hypotheses": [
                    "Unconfirmed hypothesis: automated credential stuffing targeting SSH."
                ],
            },
            "severity_assessment": {
                "severity": "high",
                "risk_score": 82,
                "likelihood": "high",
                "impact": "high",
                "is_recurring_pattern": recurring,
                "rationale": "High-volume authentication failures against a previously targeted server.",
            },
            "observed_evidence": [
                "[auth.log] 120 failed password attempts from 198.51.100.44"
            ],
            "missing_evidence": [
                "Post-authentication shell command history and EDR process tree for SERVER-01."
            ],
            "historical_matches": (
                historical_matches
                if historical_matches is not None
                else [
                    {
                        "memory_id": "mem-001",
                        "incident_id": "INC-001",
                        "historical_finding": "Past SERVER-01 credential compromise resolved via credential reset.",
                        "resolution_relevance": "Confirmed resolution from INC-001 (credential reset & review) is directly relevant.",
                        "confirmed_outcome_available": True,
                    }
                ]
            ),
            "similarities": (
                similarities
                if similarities is not None
                else ["Repeated failed logins targeting SERVER-01 match INC-001."]
            ),
            "differences": ["Source IP 198.51.100.44 was not observed in INC-001."],
            "recommended_actions": {
                "safe_investigation_steps": [
                    "Inspect /var/log/auth.log for any accepted sessions from 198.51.100.44."
                ],
                "safe_containment_steps": [
                    "Prepare perimeter firewall block for 198.51.100.44 pending analyst approval."
                ],
                "escalation_level": "P2 - Urgent SOC Escalation",
                "recommended_owner": "Tier-2 / Tier-3 SOC Lead",
            },
            "confidence_explanation": {
                "confidence": 0.86,
                "explanation": "Strong authentication log evidence and matching historical incident INC-001, limited by missing EDR process telemetry.",
                "fact_vs_hypothesis_note": "auth.log entries are observed facts; credential stuffing root cause is an unconfirmed AI hypothesis; INC-001 is a verified Hindsight record.",
            },
        }
    )


@pytest.mark.asyncio
async def test_groq_analyzer_strips_fabricated_history_when_memory_empty(
    tmp_path: Path,
) -> None:
    settings = Settings(sqlite_db_path=tmp_path / "test.db", groq_api_key="gsk_test")
    analyzer = GroqIncidentAnalyzer(
        settings,
        client=_FakeAsyncGroq(
            _sample_groq_json(
                historical_matches=[
                    {
                        "memory_id": "fake-999",
                        "incident_id": "INC-FAKE",
                        "historical_finding": "Invented incident",
                        "resolution_relevance": "Claimed success",
                        "confirmed_outcome_available": True,
                    }
                ],
                similarities=["Invented similarity"],
                recurring=True,
            )
        ),  # type: ignore[arg-type]
    )
    empty_recall = RecallIncidentsResult(
        bank_id="aegisops-cyber-incidents",
        query="SERVER-01",
        empty=True,
        total_results=0,
        incidents=[],
        prompt_context="No relevant historical incidents found in Hindsight memory.",
    )
    bundle = await analyzer.analyze_incident(
        IncidentAnalyzeRequest(
            incident_description="Repeated failed logins on SERVER-01",
            asset="SERVER-01",
        ),
        empty_recall,
    )
    assert bundle.historical_matches == []
    assert bundle.similarities == []
    assert bundle.severity_assessment.is_recurring_pattern is False
    assert bundle.confidence_explanation.verified_fact is False
    assert bundle.recommended_actions.automated_destructive_actions_executed is False


@pytest.mark.asyncio
async def test_groq_analyzer_rejects_invalid_json(tmp_path: Path) -> None:
    settings = Settings(sqlite_db_path=tmp_path / "test.db", groq_api_key="gsk_test")
    analyzer = GroqIncidentAnalyzer(
        settings, client=_FakeAsyncGroq("not json")  # type: ignore[arg-type]
    )
    empty_recall = RecallIncidentsResult(
        bank_id="aegisops-cyber-incidents",
        query="test",
        empty=True,
        total_results=0,
        incidents=[],
        prompt_context="No relevant historical incidents found in Hindsight memory.",
    )
    with pytest.raises(AnalyzerOutputError):
        await analyzer.analyze_incident(
            IncidentAnalyzeRequest(incident_description="Alert spike"), empty_recall
        )


class _StubMemory:
    def __init__(self, *, empty: bool = False, raise_timeout: bool = False) -> None:
        self._empty = empty
        self._raise_timeout = raise_timeout
        self.retained_records: list[dict] = []

    async def aclose(self) -> None:
        return None

    async def ahealth_check(self) -> dict:
        return {
            "connected": True,
            "base_url": "http://localhost:8888",
            "bank_id": "aegisops-cyber-incidents",
            "api_version": "1.3.0",
        }

    async def arecall_incidents(self, query, **kwargs) -> RecallIncidentsResult:
        if self._raise_timeout:
            raise HindsightTimeoutError("Hindsight recall timed out.")
        if self._empty:
            return RecallIncidentsResult(
                bank_id="aegisops-cyber-incidents",
                query=str(query),
                empty=True,
                total_results=0,
                incidents=[],
                prompt_context="No relevant historical incidents found in Hindsight memory.",
            )
        return RecallIncidentsResult(
            bank_id="aegisops-cyber-incidents",
            query=str(query),
            empty=False,
            total_results=1,
            incidents=[
                RecalledIncidentItem(
                    memory_id="mem-001",
                    incident_id="INC-001",
                    text="Past SERVER-01 credential compromise resolved via credential reset.",
                    metadata={"status": "resolved", "has_resolution": "true"},
                    score=0.93,
                )
            ],
            prompt_context="[1] Incident=INC-001: Past SERVER-01 credential compromise.",
        )

    async def aretain_incident(self, incident, **kwargs) -> RetainIncidentResult:
        self.retained_records.append(incident.model_dump())
        return RetainIncidentResult(
            success=True,
            bank_id="aegisops-cyber-incidents",
            incident_id=incident.incident_id,
            items_count=1,
        )

    async def areflect_on_incidents(self, query: str, **kwargs) -> ReflectIncidentsResult:
        return ReflectIncidentsResult(
            bank_id="aegisops-cyber-incidents",
            query=query,
            empty=False,
            synthesis="SERVER-01 incidents involve SSH brute-force mitigated via credential rotation.",
            based_on=[
                ReflectSupportingFact(
                    memory_id="mem-001",
                    incident_id="INC-001",
                    text="Credential reset resolved SERVER-01.",
                )
            ],
        )


def test_all_six_endpoints_end_to_end(tmp_path: Path) -> None:
    db_path = tmp_path / "aegisops_all.db"
    settings = Settings(
        sqlite_db_path=db_path,
        groq_api_key="gsk_super_secret",
        hindsight_base_url="http://localhost:8888",
    )
    app = create_app(settings)
    with TestClient(app) as client:
        stub_memory = _StubMemory()
        app.state.engine = ResponseEngine(
            settings=settings,
            store=SQLiteIncidentStore(db_path),
            memory=stub_memory,  # type: ignore[arg-type]
            analyzer=GroqIncidentAnalyzer(
                settings, client=_FakeAsyncGroq(_sample_groq_json())  # type: ignore[arg-type]
            ),
        )
        app.state.engine.initialize()

        # 6. GET /health and /api/health (and confirm API keys are never exposed)
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"
        assert "gsk_super_secret" not in health.text
        api_health = client.get("/api/health")
        assert api_health.status_code == 200
        assert api_health.json()["status"] == "ok"

        # 1. POST /incidents/analyze (does NOT write unconfirmed analysis to Hindsight)
        analyze = client.post(
            "/incidents/analyze",
            json={
                "incident_id": "INC-200",
                "event_type": "Suspicious Authentication",
                "asset": "SERVER-01",
                "incident_description": "Burst of failed SSH logins followed by unusual IP login.",
                "structured_evidence": [
                    {
                        "source": "auth.log",
                        "detail": "120 failed password attempts from 198.51.100.44",
                        "indicator_type": "ip",
                    }
                ],
                "iocs": ["198.51.100.44"],
            },
        )
        assert analyze.status_code == 200
        assert analyze.json()["is_ai_conclusion_verified"] is False
        assert len(stub_memory.retained_records) == 0

        # 2. POST /incidents/retain (save verified incident investigation & outcome)
        retain = client.post(
            "/incidents/retain",
            json={
                "incident_id": "INC-001",
                "event_type": "Suspicious Authentication",
                "asset": "SERVER-01",
                "severity": "high",
                "status": "resolved",
                "event_description": "Repeated failed logins and unusual login location on SERVER-01.",
                "evidence": ["Repeated failed logins", "Unusual login location"],
                "iocs": ["SERVER-01"],
                "confirmed_root_cause": "Simulated credential compromise",
                "resolution": "Credential reset and account review",
                "analyst_feedback": "Verified true positive.",
            },
        )
        assert retain.status_code == 201
        assert retain.json()["success"] is True
        assert retain.json()["is_verified"] is True
        assert len(stub_memory.retained_records) == 1

        # 3. POST /memory/recall (and POST /memory/reflect)
        recall = client.post("/memory/recall", json={"query": "SERVER-01 failed logins"})
        assert recall.status_code == 200
        assert recall.json()["total_results"] == 1

        reflect = client.post("/memory/reflect", json={"query": "Recurring risks on SERVER-01?"})
        assert reflect.status_code == 200
        assert "SERVER-01" in reflect.json()["synthesis"]

        # 4. POST /incidents/feedback (analyst verifies INC-200 and retains outcome)
        feedback = client.post(
            "/incidents/feedback",
            json={
                "incident_id": "INC-200",
                "verdict": "confirmed_true_positive",
                "status": "resolved",
                "confirmed_root_cause": "Exposed SSH password auth abused by 198.51.100.44",
                "resolution": "Blocked 198.51.100.44 and enforced SSH key auth",
                "analyst_feedback": "Confirmed credential attack; historical INC-001 match was accurate.",
                "analyst_name": "SOC-Lead",
            },
        )
        assert feedback.status_code == 200
        assert feedback.json()["is_verified"] is True
        assert feedback.json()["hindsight_retained"] is True
        assert len(stub_memory.retained_records) == 2

        missing_feedback = client.post(
            "/incidents/feedback",
            json={
                "incident_id": "INC-DOES-NOT-EXIST",
                "verdict": "false_positive",
                "status": "closed",
                "confirmed_root_cause": "Benign scanner",
                "resolution": "No action needed",
                "analyst_feedback": "Authorized internal vulnerability scan.",
            },
        )
        assert missing_feedback.status_code == 404

        # 5. GET /incidents/history
        history = client.get("/incidents/history")
        assert history.status_code == 200
        hist_body = history.json()
        assert hist_body["total"] == 2
        assert hist_body["verified_count"] == 2
        assert hist_body["retained_count"] == 2
        assert hist_body["severity_counts"]["high"] == 2


def test_post_incidents_analyze_validation_error(tmp_path: Path) -> None:
    settings = Settings(sqlite_db_path=tmp_path / "val.db", groq_api_key="gsk_test")
    app = create_app(settings)
    with TestClient(app) as client:
        res = client.post("/incidents/analyze", json={"asset": "SERVER-01"})
        assert res.status_code == 422


def test_post_incidents_analyze_hindsight_timeout_returns_504(tmp_path: Path) -> None:
    db_path = tmp_path / "timeout.db"
    settings = Settings(
        sqlite_db_path=db_path,
        groq_api_key="gsk_test",
        hindsight_base_url="http://localhost:8888",
    )
    app = create_app(settings)
    with TestClient(app) as client:
        app.state.engine = ResponseEngine(
            settings=settings,
            store=SQLiteIncidentStore(db_path),
            memory=_StubMemory(raise_timeout=True),  # type: ignore[arg-type]
            analyzer=GroqIncidentAnalyzer(
                settings, client=_FakeAsyncGroq(_sample_groq_json())  # type: ignore[arg-type]
            ),
        )
        app.state.engine.initialize()

        res = client.post(
            "/incidents/analyze",
            json={"incident_description": "Repeated failed logins on SERVER-01"},
        )
        assert res.status_code == 504
        assert "timed out" in res.json()["detail"].lower()
