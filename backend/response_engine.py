"""Operational incident response engine combining SQLite, Groq reasoning, and Hindsight."""

from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from config import ConfigError, Settings
from hindsight_memory import (
    HindsightIncidentMemory,
    HindsightMemoryError,
    IncidentMemoryRecord,
)
from incident_analyzer import (
    GroqIncidentAnalyzer,
    collect_observed_evidence,
    compose_event_description,
)
from schemas import (
    HealthComponentStatus,
    HealthResponse,
    HistoricalIncidentRecord,
    IncidentAnalyzeRequest,
    IncidentAnalyzeResponse,
    IncidentFeedbackRequest,
    IncidentFeedbackResponse,
    IncidentHistoryResponse,
    IncidentRetainRequest,
    IncidentRetainResponse,
    IncidentStatus,
    IncidentTimelineEvent,
    MemoryRecallRequest,
    MemoryRecallResponse,
    MemoryReflectRequest,
    MemoryReflectResponse,
    RecalledMemorySummary,
    SeverityLevel,
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _generate_incident_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    suffix = uuid.uuid4().hex[:6].upper()
    return f"INC-{stamp}-{suffix}"


class SQLiteIncidentStore:
    """Lightweight SQLite operational store for incidents and audit timeline events."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(self.db_path), timeout=15.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def init_schema(self) -> None:
        """Create SQLite tables if they do not yet exist."""
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS incidents (
                    incident_id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    asset TEXT,
                    severity TEXT NOT NULL,
                    status TEXT NOT NULL,
                    event_description TEXT NOT NULL,
                    evidence_json TEXT NOT NULL,
                    iocs_json TEXT NOT NULL,
                    mitre_json TEXT NOT NULL,
                    analysis_json TEXT,
                    confirmed_root_cause TEXT,
                    resolution TEXT,
                    analyst_feedback TEXT,
                    is_verified INTEGER NOT NULL DEFAULT 0,
                    hindsight_retained INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS incident_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    incident_id TEXT NOT NULL,
                    event_kind TEXT NOT NULL,
                    message TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (incident_id) REFERENCES incidents (incident_id) ON DELETE CASCADE
                );
                """
            )
            existing_cols = {
                row["name"]
                for row in conn.execute("PRAGMA table_info(incidents);").fetchall()
            }
            migrations = {
                "analysis_json": "TEXT",
                "confirmed_root_cause": "TEXT",
                "resolution": "TEXT",
                "analyst_feedback": "TEXT",
                "is_verified": "INTEGER NOT NULL DEFAULT 0",
                "hindsight_retained": "INTEGER NOT NULL DEFAULT 0",
            }
            for col_name, col_def in migrations.items():
                if col_name not in existing_cols:
                    conn.execute(
                        f"ALTER TABLE incidents ADD COLUMN {col_name} {col_def};"
                    )

    def check_health(self) -> tuple[bool, str]:
        """Verify SQLite database readability and schema availability."""
        try:
            with self._connect() as conn:
                conn.execute("SELECT COUNT(*) FROM incidents;").fetchone()
            return True, f"SQLite ready ({self.db_path.name})"
        except Exception as exc:
            return False, f"SQLite error: {type(exc).__name__}"

    def save_analysis(
        self,
        *,
        request: IncidentAnalyzeRequest,
        response: IncidentAnalyzeResponse,
        description: str,
        evidence: list[str],
    ) -> None:
        """Store an unconfirmed AI incident analysis record in SQLite."""
        now = response.created_at
        asset = request.asset or (
            response.event_classification.affected_assets[0]
            if response.event_classification.affected_assets
            else None
        )
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO incidents (
                    incident_id, title, event_type, asset, severity, status,
                    event_description, evidence_json, iocs_json, mitre_json,
                    analysis_json, is_verified, hindsight_retained, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
                ON CONFLICT(incident_id) DO UPDATE SET
                    title = excluded.title,
                    event_type = excluded.event_type,
                    asset = excluded.asset,
                    severity = excluded.severity,
                    status = excluded.status,
                    event_description = excluded.event_description,
                    evidence_json = excluded.evidence_json,
                    iocs_json = excluded.iocs_json,
                    mitre_json = excluded.mitre_json,
                    analysis_json = excluded.analysis_json,
                    updated_at = excluded.updated_at;
                """,
                (
                    response.incident_id,
                    response.event_classification.title,
                    response.event_classification.category,
                    asset,
                    response.severity_assessment.severity,
                    response.status,
                    description,
                    json.dumps(evidence),
                    json.dumps(response.event_classification.extracted_iocs),
                    json.dumps(response.event_classification.mitre_techniques),
                    response.model_dump_json(),
                    now,
                    now,
                ),
            )
            conn.execute(
                """
                INSERT INTO incident_events (incident_id, event_kind, message, created_at)
                VALUES (?, ?, ?, ?);
                """,
                (
                    response.incident_id,
                    "analyzed",
                    (
                        f"Groq AI analysis ({response.confidence_explanation.model}) with "
                        f"{response.historical_cases_found} real Hindsight case(s); "
                        "unconfirmed until analyst verification."
                    ),
                    now,
                ),
            )

    def upsert_verified_incident(
        self,
        *,
        incident_id: str,
        title: str,
        event_type: str,
        asset: str | None,
        severity: SeverityLevel,
        status: IncidentStatus,
        event_description: str,
        evidence: list[str],
        iocs: list[str],
        confirmed_root_cause: str,
        resolution: str,
        analyst_feedback: str | None,
        hindsight_retained: bool,
        event_kind: str,
        event_message: str,
        timestamp: str,
    ) -> None:
        """Persist a verified investigation outcome into SQLite."""
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO incidents (
                    incident_id, title, event_type, asset, severity, status,
                    event_description, evidence_json, iocs_json, mitre_json,
                    confirmed_root_cause, resolution, analyst_feedback,
                    is_verified, hindsight_retained, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, 1, ?, ?, ?)
                ON CONFLICT(incident_id) DO UPDATE SET
                    status = excluded.status,
                    confirmed_root_cause = excluded.confirmed_root_cause,
                    resolution = excluded.resolution,
                    analyst_feedback = excluded.analyst_feedback,
                    is_verified = 1,
                    hindsight_retained = excluded.hindsight_retained,
                    updated_at = excluded.updated_at;
                """,
                (
                    incident_id,
                    title,
                    event_type,
                    asset,
                    severity,
                    status,
                    event_description,
                    json.dumps(evidence),
                    json.dumps(iocs),
                    confirmed_root_cause,
                    resolution,
                    analyst_feedback,
                    int(hindsight_retained),
                    timestamp,
                    timestamp,
                ),
            )
            conn.execute(
                """
                INSERT INTO incident_events (incident_id, event_kind, message, created_at)
                VALUES (?, ?, ?, ?);
                """,
                (incident_id, event_kind, event_message, timestamp),
            )

    def _row_to_record(
        self,
        row: sqlite3.Row,
        timeline: list[IncidentTimelineEvent] | None = None,
    ) -> HistoricalIncidentRecord:
        analysis_raw = row["analysis_json"]
        analysis = (
            IncidentAnalyzeResponse.model_validate_json(analysis_raw)
            if analysis_raw
            else None
        )
        return HistoricalIncidentRecord(
            incident_id=row["incident_id"],
            title=row["title"],
            event_type=row["event_type"],
            asset=row["asset"],
            severity=row["severity"],
            status=row["status"],
            event_description=row["event_description"],
            evidence=json.loads(row["evidence_json"] or "[]"),
            iocs=json.loads(row["iocs_json"] or "[]"),
            mitre_techniques=json.loads(row["mitre_json"] or "[]"),
            confirmed_root_cause=row["confirmed_root_cause"],
            resolution=row["resolution"],
            analyst_feedback=row["analyst_feedback"],
            is_verified=bool(row["is_verified"]),
            hindsight_retained=bool(row["hindsight_retained"]),
            analysis=analysis,
            created_at=row["created_at"],
            updated_at=row["updated_at"],
            timeline=timeline or [],
        )

    def get_incident(self, incident_id: str) -> HistoricalIncidentRecord | None:
        """Fetch one incident and its audit timeline from SQLite."""
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM incidents WHERE incident_id = ?;",
                (incident_id,),
            ).fetchone()
            if row is None:
                return None
            events = conn.execute(
                "SELECT id, incident_id, event_kind, message, created_at "
                "FROM incident_events WHERE incident_id = ? ORDER BY id ASC;",
                (incident_id,),
            ).fetchall()
        timeline = [
            IncidentTimelineEvent(
                id=e["id"],
                incident_id=e["incident_id"],
                event_kind=e["event_kind"],
                message=e["message"],
                created_at=e["created_at"],
            )
            for e in events
        ]
        return self._row_to_record(row, timeline=timeline)

    def list_history(
        self,
        *,
        status: IncidentStatus | None = None,
        severity: SeverityLevel | None = None,
        limit: int = 100,
    ) -> IncidentHistoryResponse:
        """Fetch stored incident history and live SQLite aggregate counts."""
        clauses: list[str] = []
        params: list[Any] = []
        if status:
            clauses.append("status = ?")
            params.append(status)
        if severity:
            clauses.append("severity = ?")
            params.append(severity)

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT * FROM incidents {where_sql} ORDER BY updated_at DESC LIMIT ?;",
                (*params, limit),
            ).fetchall()
            events_rows = conn.execute(
                "SELECT id, incident_id, event_kind, message, created_at "
                "FROM incident_events ORDER BY id ASC;"
            ).fetchall()

        timeline_by_id: dict[str, list[IncidentTimelineEvent]] = {}
        for ev in events_rows:
            timeline_by_id.setdefault(ev["incident_id"], []).append(
                IncidentTimelineEvent(
                    id=ev["id"],
                    incident_id=ev["incident_id"],
                    event_kind=ev["event_kind"],
                    message=ev["message"],
                    created_at=ev["created_at"],
                )
            )

        records = [
            self._row_to_record(row, timeline=timeline_by_id.get(row["incident_id"], []))
            for row in rows
        ]
        severity_counts: dict[str, int] = {}
        status_counts: dict[str, int] = {}
        verified_count = 0
        retained_count = 0
        for rec in records:
            severity_counts[rec.severity] = severity_counts.get(rec.severity, 0) + 1
            status_counts[rec.status] = status_counts.get(rec.status, 0) + 1
            if rec.is_verified:
                verified_count += 1
            if rec.hindsight_retained:
                retained_count += 1

        return IncidentHistoryResponse(
            total=len(records),
            verified_count=verified_count,
            retained_count=retained_count,
            severity_counts=severity_counts,
            status_counts=status_counts,
            incidents=records,
        )


class ResponseEngine:
    """Coordinates mandatory Hindsight retrieval, Groq analysis, and SQLite storage."""

    def __init__(
        self,
        settings: Settings,
        store: SQLiteIncidentStore | None = None,
        memory: HindsightIncidentMemory | None = None,
        analyzer: GroqIncidentAnalyzer | None = None,
    ) -> None:
        self.settings = settings
        self.store = store or SQLiteIncidentStore(settings.sqlite_db_path)
        self._memory = memory
        self.analyzer = analyzer or GroqIncidentAnalyzer(settings)

    def initialize(self) -> None:
        """Initialize operational SQLite tables."""
        self.store.init_schema()

    def _get_memory(self) -> HindsightIncidentMemory:
        if self._memory is None:
            self._memory = HindsightIncidentMemory(self.settings.to_hindsight_config())
        return self._memory

    async def aclose(self) -> None:
        """Close underlying async Groq and Hindsight clients."""
        await self.analyzer.aclose()
        if self._memory is not None:
            await self._memory.aclose()
            self._memory = None

    async def analyze_incident(
        self,
        request: IncidentAnalyzeRequest,
    ) -> IncidentAnalyzeResponse:
        """Retrieve Hindsight cases, run Groq AI reasoning, and persist unconfirmed triage."""
        memory = self._get_memory()
        incident_id = (request.incident_id or "").strip() or _generate_incident_id()
        description = compose_event_description(request)
        evidence = collect_observed_evidence(request)

        analysis_payload, recalled_memory = await self.analyzer.analyze_with_hindsight(
            request,
            memory,
            incident_id_hint=incident_id,
        )

        response = IncidentAnalyzeResponse(
            incident_id=incident_id,
            status="investigating",
            is_ai_conclusion_verified=False,
            historical_cases_found=recalled_memory.total_results,
            incident_summary=analysis_payload.incident_summary,
            event_classification=analysis_payload.event_classification,
            severity_assessment=analysis_payload.severity_assessment,
            observed_evidence=analysis_payload.observed_evidence,
            missing_evidence=analysis_payload.missing_evidence,
            historical_matches=analysis_payload.historical_matches,
            similarities=analysis_payload.similarities,
            differences=analysis_payload.differences,
            recommended_actions=analysis_payload.recommended_actions,
            confidence_explanation=analysis_payload.confidence_explanation,
            created_at=_utc_now_iso(),
        )
        self.store.save_analysis(
            request=request,
            response=response,
            description=description,
            evidence=evidence,
        )
        return response

    async def retain_incident_outcome(
        self,
        request: IncidentRetainRequest,
    ) -> IncidentRetainResponse:
        """Retain a confirmed incident investigation and outcome in Hindsight and SQLite."""
        memory = self._get_memory()
        record = IncidentMemoryRecord(
            incident_id=request.incident_id,
            title=request.title or request.event_type or f"Incident {request.incident_id}",
            event_type=request.event_type,
            asset=request.asset,
            severity=request.severity,
            status=request.status,
            event_description=request.event_description,
            evidence=request.evidence or None,
            iocs=request.iocs,
            confirmed_root_cause=request.confirmed_root_cause,
            resolution=request.resolution,
            analyst_feedback=request.analyst_feedback,
            tags=request.tags,
        )
        retain_res = await memory.aretain_incident(
            record,
            update_mode="replace",
            retain_async=False,
        )
        now = _utc_now_iso()
        self.store.upsert_verified_incident(
            incident_id=request.incident_id,
            title=record.resolved_title,
            event_type=request.event_type or "Verified Incident",
            asset=request.asset,
            severity=request.severity,
            status=request.status,
            event_description=request.event_description,
            evidence=request.evidence,
            iocs=request.iocs,
            confirmed_root_cause=request.confirmed_root_cause,
            resolution=request.resolution,
            analyst_feedback=request.analyst_feedback,
            hindsight_retained=retain_res.success,
            event_kind="retained",
            event_message=(
                f"Verified investigation and outcome retained in Hindsight bank "
                f"'{retain_res.bank_id}'."
            ),
            timestamp=now,
        )
        return IncidentRetainResponse(
            success=retain_res.success,
            incident_id=request.incident_id,
            bank_id=retain_res.bank_id,
            items_count=retain_res.items_count,
            status=request.status,
            is_verified=True,
            retained_at=now,
        )

    async def recall_memory(
        self,
        request: MemoryRecallRequest,
    ) -> MemoryRecallResponse:
        """Retrieve relevant historical incidents directly from Hindsight."""
        memory = self._get_memory()
        result = await memory.arecall_incidents(
            request.query,
            max_tokens=request.max_tokens,
            budget=request.budget,
            tags=request.tags,
        )
        return MemoryRecallResponse(
            bank_id=result.bank_id,
            query=result.query,
            empty=result.empty,
            total_results=result.total_results,
            incidents=[
                RecalledMemorySummary(
                    memory_id=item.memory_id,
                    incident_id=item.incident_id,
                    text=item.text,
                    fact_type=item.fact_type,
                    context=item.context,
                    entities=item.entities,
                    tags=item.tags,
                    metadata=item.metadata,
                    occurred_start=item.occurred_start,
                    score=item.score,
                )
                for item in result.incidents
            ],
            prompt_context=result.prompt_context,
        )

    async def reflect_memory(
        self,
        request: MemoryReflectRequest,
    ) -> MemoryReflectResponse:
        """Synthesize patterns across historical incidents via Hindsight reflect()."""
        memory = self._get_memory()
        result = await memory.areflect_on_incidents(
            request.query,
            context=request.context,
            budget=request.budget,
            tags=request.tags,
        )
        return MemoryReflectResponse(
            bank_id=result.bank_id,
            query=result.query,
            empty=result.empty,
            synthesis=result.synthesis,
            supporting_facts_count=len(result.based_on),
            supporting_facts=[fact.model_dump() for fact in result.based_on],
        )

    async def submit_feedback(
        self,
        request: IncidentFeedbackRequest,
    ) -> IncidentFeedbackResponse | None:
        """Record analyst feedback and retain verified findings in Hindsight."""
        existing = self.store.get_incident(request.incident_id)
        if existing is None:
            return None

        feedback_text = request.analyst_feedback.strip()
        if request.analyst_name and request.analyst_name.strip():
            feedback_text = f"[{request.analyst_name.strip()}] {feedback_text}"
        feedback_text = f"Verdict={request.verdict}. {feedback_text}"

        retained = existing.hindsight_retained
        items_count = 0
        if request.retain_to_hindsight:
            memory = self._get_memory()
            mem_record = IncidentMemoryRecord(
                incident_id=existing.incident_id,
                title=existing.title,
                event_type=existing.event_type,
                asset=existing.asset,
                severity=existing.severity,
                status=request.status,
                event_description=existing.event_description,
                evidence=existing.evidence or None,
                iocs=existing.iocs,
                confirmed_root_cause=request.confirmed_root_cause,
                resolution=request.resolution,
                analyst_feedback=feedback_text,
                tags=existing.mitre_techniques,
            )
            retain_res = await memory.aretain_incident(
                mem_record,
                update_mode="replace",
                retain_async=False,
            )
            retained = retain_res.success
            items_count = retain_res.items_count

        now = _utc_now_iso()
        self.store.upsert_verified_incident(
            incident_id=existing.incident_id,
            title=existing.title,
            event_type=existing.event_type,
            asset=existing.asset,
            severity=existing.severity,
            status=request.status,
            event_description=existing.event_description,
            evidence=existing.evidence,
            iocs=existing.iocs,
            confirmed_root_cause=request.confirmed_root_cause,
            resolution=request.resolution,
            analyst_feedback=feedback_text,
            hindsight_retained=retained,
            event_kind="feedback",
            event_message=(
                f"Analyst feedback ({request.verdict}) recorded; "
                f"status={request.status}; hindsight_retained={retained}."
            ),
            timestamp=now,
        )
        return IncidentFeedbackResponse(
            incident_id=existing.incident_id,
            verdict=request.verdict,
            status=request.status,
            is_verified=True,
            hindsight_retained=retained,
            items_count=items_count,
            updated_at=now,
        )

    def get_history(
        self,
        *,
        status: IncidentStatus | None = None,
        severity: SeverityLevel | None = None,
        limit: int = 100,
    ) -> IncidentHistoryResponse:
        """Return stored operational incident records and aggregate counts."""
        return self.store.list_history(status=status, severity=severity, limit=limit)

    async def health_check(self) -> HealthResponse:
        """Check SQLite, Groq configuration, and live Hindsight connectivity."""
        sqlite_ok, sqlite_detail = self.store.check_health()

        groq_configured = bool(self.settings.groq_api_key)
        groq_status = HealthComponentStatus(
            configured=groq_configured,
            healthy=groq_configured,
            detail=(
                f"Configured (model={self.settings.groq_model})"
                if groq_configured
                else "GROQ_API_KEY not set"
            ),
        )

        hs_configured = bool(self.settings.hindsight_base_url)
        if not hs_configured:
            hs_status = HealthComponentStatus(
                configured=False,
                healthy=False,
                detail="HINDSIGHT_BASE_URL not set",
            )
        else:
            try:
                memory = self._get_memory()
                hs_info = await memory.ahealth_check()
                hs_status = HealthComponentStatus(
                    configured=True,
                    healthy=True,
                    detail=(
                        f"Connected ({hs_info.get('base_url')}, "
                        f"bank={hs_info.get('bank_id')}, "
                        f"version={hs_info.get('api_version') or 'ok'})"
                    ),
                )
            except (ConfigError, HindsightMemoryError) as exc:
                hs_status = HealthComponentStatus(
                    configured=hs_configured,
                    healthy=False,
                    detail=str(exc),
                )

        overall = "ok" if (sqlite_ok and groq_status.healthy and hs_status.healthy) else "degraded"
        return HealthResponse(
            status=overall,
            app_name=self.settings.app_name,
            version=self.settings.app_version,
            sqlite=HealthComponentStatus(
                configured=True,
                healthy=sqlite_ok,
                detail=sqlite_detail,
            ),
            groq=groq_status,
            hindsight=hs_status,
        )
