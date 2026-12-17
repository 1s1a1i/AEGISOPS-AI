"""Persistent cybersecurity incident memory integration backed by Hindsight.

Uses the official ``hindsight-client`` Python SDK (``Hindsight``) to manage a
dedicated cybersecurity investigation memory bank and execute real ``retain``,
``recall``, and ``reflect`` operations. No in-memory or hardcoded fallbacks are
used.
"""

from __future__ import annotations

import asyncio
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

import aiohttp
from dotenv import load_dotenv
from hindsight_client import Hindsight
from hindsight_client_api.exceptions import (
    ApiException,
    ForbiddenException,
    UnauthorizedException,
)
from pydantic import BaseModel, Field

DEFAULT_BANK_ID = "aegisops-cyber-incidents"
DEFAULT_TIMEOUT_SECONDS = 60.0

CYBER_RETAIN_MISSION = (
    "Extract and preserve structured cybersecurity investigation facts: "
    "incident_id, timestamps, affected hosts/accounts, indicators of compromise "
    "(IPs, domains, file hashes, CVEs, processes, URLs), attack vectors, "
    "MITRE ATT&CK techniques, evidence artifacts, confirmed root causes, "
    "containment/remediation resolutions, and analyst feedback."
)

CYBER_REFLECT_MISSION = (
    "You are the persistent memory reasoning engine for AEGISOPS AI, a SOC "
    "incident response assistant. Synthesize prior security incidents, IOCs, "
    "confirmed root causes, containment resolutions, and analyst feedback to "
    "surface recurring attack patterns, false-positive history, and proven "
    "remediation guidance."
)


class HindsightMemoryError(RuntimeError):
    """Base error for Hindsight memory operations."""


class HindsightConfigError(HindsightMemoryError):
    """Raised when required Hindsight environment configuration is missing or invalid."""


class HindsightAuthError(HindsightMemoryError):
    """Raised when Hindsight rejects authentication credentials (HTTP 401/403)."""


class HindsightTimeoutError(HindsightMemoryError):
    """Raised when a Hindsight API request exceeds the configured timeout."""


class HindsightConnectionError(HindsightMemoryError):
    """Raised when the Hindsight API endpoint cannot be reached."""


class HindsightAPIError(HindsightMemoryError):
    """Raised when the Hindsight API returns an unexpected error response."""


class HindsightConfig(BaseModel):
    """Environment-driven configuration for connecting to Hindsight."""

    base_url: str
    api_key: str | None = Field(default=None, repr=False)
    bank_id: str = DEFAULT_BANK_ID
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS

    @classmethod
    def from_env(cls, env_file: str | Path | None = None) -> "HindsightConfig":
        """Load Hindsight configuration from environment variables and optional .env file."""
        if env_file is not None:
            load_dotenv(dotenv_path=env_file, override=False)
        else:
            backend_env = Path(__file__).resolve().parent / ".env"
            root_env = Path(__file__).resolve().parent.parent / ".env"
            if backend_env.exists():
                load_dotenv(dotenv_path=backend_env, override=False)
            elif root_env.exists():
                load_dotenv(dotenv_path=root_env, override=False)
            else:
                load_dotenv(override=False)

        base_url = (
            os.getenv("HINDSIGHT_BASE_URL") or os.getenv("HINDSIGHT_API_URL") or ""
        ).strip().rstrip("/")
        if not base_url:
            raise HindsightConfigError(
                "HINDSIGHT_BASE_URL (or HINDSIGHT_API_URL) environment variable is required."
            )
        if not base_url.startswith(("http://", "https://")):
            raise HindsightConfigError(
                "HINDSIGHT_BASE_URL must start with 'http://' or 'https://'."
            )

        raw_key = os.getenv("HINDSIGHT_API_KEY")
        api_key = raw_key.strip() if raw_key and raw_key.strip() else None

        if "api.hindsight.ai" in base_url and not api_key:
            raise HindsightConfigError(
                "HINDSIGHT_API_KEY is required when connecting to Hindsight Cloud."
            )

        bank_id = (os.getenv("HINDSIGHT_BANK_ID") or DEFAULT_BANK_ID).strip()
        if not bank_id:
            raise HindsightConfigError("HINDSIGHT_BANK_ID must not be empty.")

        raw_timeout = (os.getenv("HINDSIGHT_TIMEOUT_SECONDS") or "").strip()
        timeout_seconds = DEFAULT_TIMEOUT_SECONDS
        if raw_timeout:
            try:
                timeout_seconds = float(raw_timeout)
            except ValueError as exc:
                raise HindsightConfigError(
                    "HINDSIGHT_TIMEOUT_SECONDS must be a positive number."
                ) from exc
            if timeout_seconds <= 0:
                raise HindsightConfigError(
                    "HINDSIGHT_TIMEOUT_SECONDS must be greater than zero."
                )

        return cls(
            base_url=base_url,
            api_key=api_key,
            bank_id=bank_id,
            timeout_seconds=timeout_seconds,
        )


class IncidentMemoryRecord(BaseModel):
    """Structured cybersecurity incident payload retained in Hindsight."""

    incident_id: str = Field(..., min_length=1)
    event_description: str | None = None
    event_type: str | None = None
    asset: str | None = None
    title: str | None = None
    severity: str | None = None
    status: str | None = None
    outcome: str | None = None
    evidence: list[str] | dict[str, Any] | str | None = None
    observations: list[str] | None = None
    iocs: list[str] = Field(default_factory=list)
    confirmed_root_cause: str | None = None
    resolution: str | None = None
    analyst_feedback: str | None = None
    timestamp: datetime | str | None = None
    tags: list[str] = Field(default_factory=list)
    metadata: dict[str, str] = Field(default_factory=dict)

    @property
    def resolved_title(self) -> str:
        return self.title or self.event_type or "Untitled Security Incident"

    @property
    def resolved_status(self) -> str:
        return self.status or self.outcome or "open"

    @property
    def resolved_evidence(self) -> list[str] | dict[str, Any] | str | None:
        if self.evidence is not None:
            return self.evidence
        return self.observations

    @property
    def resolved_description(self) -> str:
        if self.event_description and self.event_description.strip():
            return self.event_description.strip()
        parts: list[str] = []
        if self.event_type:
            parts.append(f"Event Type: {self.event_type}")
        if self.asset:
            parts.append(f"Affected Asset: {self.asset}")
        if self.observations:
            parts.append("Observations: " + "; ".join(self.observations))
        if not parts:
            raise ValueError(
                "Incident must include event_description or event_type/observations."
            )
        return " | ".join(parts)


class RetainIncidentResult(BaseModel):
    """Structured result returned after retaining an incident in Hindsight."""

    success: bool
    bank_id: str
    incident_id: str
    items_count: int
    retain_async: bool = False
    operation_id: str | None = None


class RecalledIncidentItem(BaseModel):
    """Single memory item retrieved from Hindsight recall."""

    memory_id: str
    incident_id: str | None = None
    text: str
    fact_type: str | None = None
    context: str | None = None
    entities: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    metadata: dict[str, str] = Field(default_factory=dict)
    occurred_start: str | None = None
    occurred_end: str | None = None
    mentioned_at: str | None = None
    score: float | None = None


class RecallIncidentsResult(BaseModel):
    """Structured recall response consumable by the AI reasoning module."""

    bank_id: str
    query: str
    empty: bool
    total_results: int
    incidents: list[RecalledIncidentItem] = Field(default_factory=list)
    entities: dict[str, Any] = Field(default_factory=dict)
    prompt_context: str


class ReflectSupportingFact(BaseModel):
    """Fact reference backing a Hindsight reflection response."""

    memory_id: str
    incident_id: str | None = None
    text: str
    fact_type: str | None = None
    context: str | None = None
    metadata: dict[str, str] = Field(default_factory=dict)


class ReflectIncidentsResult(BaseModel):
    """Structured reflection synthesis consumable by the AI reasoning module."""

    bank_id: str
    query: str
    empty: bool
    synthesis: str
    structured_output: Any | None = None
    based_on: list[ReflectSupportingFact] = Field(default_factory=list)


def _stringify_evidence(evidence: list[str] | dict[str, Any] | str | None) -> str:
    if evidence is None:
        return "None recorded"
    if isinstance(evidence, str):
        return evidence.strip() or "None recorded"
    if isinstance(evidence, list):
        items = [str(item).strip() for item in evidence if str(item).strip()]
        return "\n".join(f"- {item}" for item in items) if items else "None recorded"
    if isinstance(evidence, dict):
        items = [f"- {k}: {v}" for k, v in evidence.items()]
        return "\n".join(items) if items else "None recorded"
    return str(evidence)


def _coerce_incident(
    incident: IncidentMemoryRecord | dict[str, Any],
) -> IncidentMemoryRecord:
    if isinstance(incident, IncidentMemoryRecord):
        return incident
    if isinstance(incident, dict):
        return IncidentMemoryRecord(**incident)
    raise TypeError("incident must be an IncidentMemoryRecord or dict.")


def _build_retain_kwargs(
    record: IncidentMemoryRecord,
    bank_id: str,
    update_mode: Literal["replace", "append"] = "replace",
    retain_async: bool = False,
) -> dict[str, Any]:
    event_time = record.timestamp
    if event_time is None:
        event_time = datetime.now(timezone.utc)

    description = record.resolved_description
    title = record.resolved_title
    status = record.resolved_status
    evidence = record.resolved_evidence

    sections = [
        f"Incident ID: {record.incident_id}",
        f"Title / Event Type: {title}",
        f"Affected Asset: {record.asset or 'Unspecified'}",
        f"Severity: {record.severity or 'unknown'}",
        f"Status / Outcome: {status}",
        f"Event Description:\n{description}",
        f"Evidence / Observations:\n{_stringify_evidence(evidence)}",
        f"Indicators of Compromise (IOCs): {', '.join(record.iocs) if record.iocs else 'None'}",
        f"Confirmed Root Cause: {record.confirmed_root_cause or 'Pending investigation'}",
        f"Resolution: {record.resolution or 'Pending remediation'}",
        f"Analyst Feedback: {record.analyst_feedback or 'None recorded'}",
    ]
    content = "\n\n".join(sections)

    metadata: dict[str, str] = {
        "incident_id": record.incident_id,
        "event_type": str(record.event_type or title),
        "asset": str(record.asset or ""),
        "severity": str(record.severity or "unknown"),
        "status": str(status),
        "has_root_cause": str(bool(record.confirmed_root_cause)).lower(),
        "has_resolution": str(bool(record.resolution)).lower(),
        "has_analyst_feedback": str(bool(record.analyst_feedback)).lower(),
    }
    for key, value in record.metadata.items():
        metadata[str(key)] = str(value)

    tags = ["incident", f"incident:{record.incident_id}"]
    if record.severity:
        tags.append(f"severity:{record.severity.lower()}")
    if status:
        tags.append(f"status:{status.lower()}")
    if record.asset:
        tags.append(f"asset:{record.asset.lower()}")
    for tag in record.tags:
        clean_tag = tag.strip()
        if clean_tag and clean_tag not in tags:
            tags.append(clean_tag)

    entities: list[dict[str, str]] = [
        {"text": record.incident_id, "type": "incident_id"}
    ]
    if record.asset and record.asset.strip():
        entities.append({"text": record.asset.strip(), "type": "asset"})
    for ioc in record.iocs:
        clean_ioc = ioc.strip()
        if clean_ioc:
            entities.append({"text": clean_ioc, "type": "ioc"})

    return {
        "bank_id": bank_id,
        "content": content,
        "timestamp": event_time,
        "context": f"Cybersecurity incident investigation {record.incident_id}",
        "document_id": record.incident_id,
        "metadata": metadata,
        "entities": entities,
        "tags": tags,
        "update_mode": update_mode,
        "retain_async": retain_async,
    }


def _build_recall_query(query: str | IncidentMemoryRecord | dict[str, Any]) -> str:
    if isinstance(query, str):
        cleaned = query.strip()
        if not cleaned:
            raise ValueError("Recall query must not be empty.")
        return cleaned

    record = _coerce_incident(query)
    parts = [record.resolved_description]
    if record.title or record.event_type:
        parts.insert(0, record.resolved_title)
    if record.asset:
        parts.append(f"Asset: {record.asset}")
    if record.iocs:
        parts.append(f"IOCs: {', '.join(record.iocs)}")
    evidence = record.resolved_evidence
    if evidence:
        parts.append(f"Evidence: {_stringify_evidence(evidence)}")
    return "\n".join(parts)


def _extract_score(scores: Any) -> float | None:
    if scores is None:
        return None
    for attr in ("final", "reranker", "semantic", "keyword"):
        val = getattr(scores, attr, None)
        if val is not None:
            return float(val)
    return None


def _normalize_recall_response(
    bank_id: str,
    query: str,
    response: Any,
) -> RecallIncidentsResult:
    raw_results = getattr(response, "results", None) or []
    items: list[RecalledIncidentItem] = []

    for entry in raw_results:
        metadata = dict(getattr(entry, "metadata", None) or {})
        incident_id = getattr(entry, "document_id", None) or metadata.get("incident_id")
        items.append(
            RecalledIncidentItem(
                memory_id=str(getattr(entry, "id", "")),
                incident_id=incident_id,
                text=str(getattr(entry, "text", "")),
                fact_type=getattr(entry, "type", None),
                context=getattr(entry, "context", None),
                entities=list(getattr(entry, "entities", None) or []),
                tags=list(getattr(entry, "tags", None) or []),
                metadata=metadata,
                occurred_start=getattr(entry, "occurred_start", None),
                occurred_end=getattr(entry, "occurred_end", None),
                mentioned_at=getattr(entry, "mentioned_at", None),
                score=_extract_score(getattr(entry, "scores", None)),
            )
        )

    entities_map: dict[str, Any] = {}
    raw_entities = getattr(response, "entities", None)
    if isinstance(raw_entities, dict):
        for name, state in raw_entities.items():
            if hasattr(state, "model_dump"):
                entities_map[str(name)] = state.model_dump()
            else:
                entities_map[str(name)] = state

    if not items:
        prompt_context = "No relevant historical incidents found in Hindsight memory."
    else:
        lines = []
        for idx, item in enumerate(items, start=1):
            label = item.incident_id or item.memory_id or f"memory-{idx}"
            score_str = f" (score={item.score:.3f})" if item.score is not None else ""
            lines.append(f"[{idx}] Incident={label}{score_str}: {item.text}")
        prompt_context = "\n".join(lines)

    return RecallIncidentsResult(
        bank_id=bank_id,
        query=query,
        empty=len(items) == 0,
        total_results=len(items),
        incidents=items,
        entities=entities_map,
        prompt_context=prompt_context,
    )


def _normalize_reflect_response(
    bank_id: str,
    query: str,
    response: Any,
) -> ReflectIncidentsResult:
    text = (getattr(response, "text", None) or "").strip()
    based_on_items: list[ReflectSupportingFact] = []

    raw_based_on = getattr(response, "based_on", None) or {}
    memories = (
        raw_based_on.get("memories", [])
        if isinstance(raw_based_on, dict)
        else getattr(raw_based_on, "memories", None) or []
    )
    for fact in memories:
        metadata = dict(getattr(fact, "metadata", None) or {})
        incident_id = getattr(fact, "document_id", None) or metadata.get("incident_id")
        based_on_items.append(
            ReflectSupportingFact(
                memory_id=str(getattr(fact, "id", "")),
                incident_id=incident_id,
                text=str(getattr(fact, "text", "")),
                fact_type=getattr(fact, "type", None),
                context=getattr(fact, "context", None),
                metadata=metadata,
            )
        )

    return ReflectIncidentsResult(
        bank_id=bank_id,
        query=query,
        empty=not bool(text),
        synthesis=text or "No historical incident synthesis available in Hindsight memory.",
        structured_output=getattr(response, "structured_output", None),
        based_on=based_on_items,
    )


def _map_hindsight_error(exc: Exception, operation: str) -> HindsightMemoryError:
    if isinstance(exc, HindsightMemoryError):
        return exc
    if isinstance(exc, (UnauthorizedException, ForbiddenException)):
        return HindsightAuthError(
            f"Hindsight authentication/authorization failed during {operation} "
            f"(HTTP {getattr(exc, 'status', '401/403')}). Check HINDSIGHT_API_KEY."
        )
    if isinstance(exc, ApiException):
        status = getattr(exc, "status", None)
        reason = getattr(exc, "reason", None) or str(exc)
        return HindsightAPIError(
            f"Hindsight API error during {operation} (status={status}): {reason}"
        )
    if isinstance(exc, (asyncio.TimeoutError, TimeoutError, aiohttp.ServerTimeoutError)):
        return HindsightTimeoutError(
            f"Hindsight request timed out during {operation}."
        )
    if isinstance(exc, (aiohttp.ClientError, ConnectionError, OSError)):
        return HindsightConnectionError(
            f"Unable to reach Hindsight server during {operation}: {type(exc).__name__}"
        )
    return HindsightMemoryError(
        f"Unexpected Hindsight failure during {operation}: {type(exc).__name__}: {exc}"
    )


class HindsightIncidentMemory:
    """Service wrapper around the official ``Hindsight`` SDK for incident response."""

    def __init__(
        self,
        config: HindsightConfig,
        client: Hindsight | None = None,
    ) -> None:
        self.config = config
        self._client = client or Hindsight(
            base_url=config.base_url,
            api_key=config.api_key,
            timeout=config.timeout_seconds,
            user_agent="aegisops-ai/0.1.0",
        )

    @classmethod
    def from_env(cls, env_file: str | Path | None = None) -> "HindsightIncidentMemory":
        """Build a HindsightIncidentMemory client using environment variables."""
        return cls(HindsightConfig.from_env(env_file=env_file))

    def close(self) -> None:
        """Close underlying HTTP client resources synchronously."""
        self._client.close()

    async def aclose(self) -> None:
        """Close underlying HTTP client resources asynchronously."""
        await self._client.aclose()

    def __enter__(self) -> "HindsightIncidentMemory":
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.close()

    async def __aenter__(self) -> "HindsightIncidentMemory":
        return self

    async def __aexit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        await self.aclose()

    def _bank_kwargs(self, target_bank_id: str) -> dict[str, Any]:
        return {
            "bank_id": target_bank_id,
            "retain_mission": CYBER_RETAIN_MISSION,
            "reflect_mission": CYBER_REFLECT_MISSION,
            "enable_observations": True,
            "enable_text_search": True,
            "enable_temporal_retrieval": True,
            "enable_graph_retrieval": True,
            "enable_reranking": True,
        }

    # --- Async methods (preferred inside FastAPI / async event loops) ---

    async def ahealth_check(self) -> dict[str, Any]:
        """Verify live connectivity to Hindsight and return server version metadata."""
        try:
            version = await self._client.aget_version()
            return {
                "connected": True,
                "base_url": self.config.base_url,
                "bank_id": self.config.bank_id,
                "api_version": getattr(version, "api_version", None),
            }
        except Exception as exc:
            raise _map_hindsight_error(exc, "health_check") from exc

    async def aensure_bank(self, bank_id: str | None = None) -> dict[str, Any]:
        """Create or update the dedicated cybersecurity investigation memory bank."""
        target_bank_id = bank_id or self.config.bank_id
        try:
            profile = await self._client.acreate_bank(**self._bank_kwargs(target_bank_id))
            return {
                "bank_id": getattr(profile, "bank_id", target_bank_id),
                "mission": getattr(profile, "mission", None),
            }
        except Exception as exc:
            raise _map_hindsight_error(exc, "ensure_bank") from exc

    async def aretain_incident(
        self,
        incident: IncidentMemoryRecord | dict[str, Any],
        *,
        bank_id: str | None = None,
        update_mode: Literal["replace", "append"] = "replace",
        retain_async: bool = False,
        ensure_bank_first: bool = True,
    ) -> RetainIncidentResult:
        """Retain a cybersecurity incident and investigation outcome in Hindsight."""
        record = _coerce_incident(incident)
        target_bank_id = bank_id or self.config.bank_id
        if ensure_bank_first:
            await self.aensure_bank(bank_id=target_bank_id)

        kwargs = _build_retain_kwargs(
            record=record,
            bank_id=target_bank_id,
            update_mode=update_mode,
            retain_async=retain_async,
        )
        try:
            response = await self._client.aretain(**kwargs)
            return RetainIncidentResult(
                success=bool(getattr(response, "success", True)),
                bank_id=getattr(response, "bank_id", target_bank_id),
                incident_id=record.incident_id,
                items_count=int(getattr(response, "items_count", 1)),
                retain_async=bool(getattr(response, "var_async", retain_async)),
                operation_id=getattr(response, "operation_id", None),
            )
        except Exception as exc:
            raise _map_hindsight_error(exc, f"retain_incident({record.incident_id})") from exc

    async def arecall_incidents(
        self,
        query: str | IncidentMemoryRecord | dict[str, Any],
        *,
        bank_id: str | None = None,
        max_tokens: int = 2048,
        budget: Literal["low", "mid", "high"] = "mid",
        tags: list[str] | None = None,
        include_entities: bool = True,
        include_chunks: bool = False,
    ) -> RecallIncidentsResult:
        """Recall relevant historical incidents from Hindsight for a new query or incident."""
        target_bank_id = bank_id or self.config.bank_id
        query_text = _build_recall_query(query)
        try:
            response = await self._client.arecall(
                bank_id=target_bank_id,
                query=query_text,
                max_tokens=max_tokens,
                budget=budget,
                tags=tags,
                include_entities=include_entities,
                include_chunks=include_chunks,
            )
            return _normalize_recall_response(target_bank_id, query_text, response)
        except Exception as exc:
            raise _map_hindsight_error(exc, "recall_incidents") from exc

    async def areflect_on_incidents(
        self,
        query: str,
        *,
        bank_id: str | None = None,
        context: str | None = None,
        budget: Literal["low", "mid", "high"] = "mid",
        tags: list[str] | None = None,
        include_facts: bool = True,
        response_schema: dict[str, Any] | None = None,
    ) -> ReflectIncidentsResult:
        """Synthesize insights across stored incidents using Hindsight reflect()."""
        cleaned_query = query.strip()
        if not cleaned_query:
            raise ValueError("Reflect query must not be empty.")
        target_bank_id = bank_id or self.config.bank_id
        try:
            response = await self._client.areflect(
                bank_id=target_bank_id,
                query=cleaned_query,
                budget=budget,
                context=context,
                tags=tags,
                include_facts=include_facts,
                response_schema=response_schema,
            )
            return _normalize_reflect_response(target_bank_id, cleaned_query, response)
        except Exception as exc:
            raise _map_hindsight_error(exc, "reflect_on_incidents") from exc

    # --- Sync methods (for scripts, CLI tools, and sync tests) ---

    def health_check(self) -> dict[str, Any]:
        """Synchronous wrapper for :meth:`ahealth_check`."""
        try:
            version = self._client.get_version()
            return {
                "connected": True,
                "base_url": self.config.base_url,
                "bank_id": self.config.bank_id,
                "api_version": getattr(version, "api_version", None),
            }
        except Exception as exc:
            raise _map_hindsight_error(exc, "health_check") from exc

    def ensure_bank(self, bank_id: str | None = None) -> dict[str, Any]:
        """Synchronous wrapper for :meth:`aensure_bank`."""
        target_bank_id = bank_id or self.config.bank_id
        try:
            profile = self._client.create_bank(**self._bank_kwargs(target_bank_id))
            return {
                "bank_id": getattr(profile, "bank_id", target_bank_id),
                "mission": getattr(profile, "mission", None),
            }
        except Exception as exc:
            raise _map_hindsight_error(exc, "ensure_bank") from exc

    def retain_incident(
        self,
        incident: IncidentMemoryRecord | dict[str, Any],
        *,
        bank_id: str | None = None,
        update_mode: Literal["replace", "append"] = "replace",
        retain_async: bool = False,
        ensure_bank_first: bool = True,
    ) -> RetainIncidentResult:
        """Synchronous wrapper for :meth:`aretain_incident`."""
        record = _coerce_incident(incident)
        target_bank_id = bank_id or self.config.bank_id
        if ensure_bank_first:
            self.ensure_bank(bank_id=target_bank_id)

        kwargs = _build_retain_kwargs(
            record=record,
            bank_id=target_bank_id,
            update_mode=update_mode,
            retain_async=retain_async,
        )
        try:
            response = self._client.retain(**kwargs)
            return RetainIncidentResult(
                success=bool(getattr(response, "success", True)),
                bank_id=getattr(response, "bank_id", target_bank_id),
                incident_id=record.incident_id,
                items_count=int(getattr(response, "items_count", 1)),
                retain_async=bool(getattr(response, "var_async", retain_async)),
                operation_id=getattr(response, "operation_id", None),
            )
        except Exception as exc:
            raise _map_hindsight_error(exc, f"retain_incident({record.incident_id})") from exc

    def recall_incidents(
        self,
        query: str | IncidentMemoryRecord | dict[str, Any],
        *,
        bank_id: str | None = None,
        max_tokens: int = 2048,
        budget: Literal["low", "mid", "high"] = "mid",
        tags: list[str] | None = None,
        include_entities: bool = True,
        include_chunks: bool = False,
    ) -> RecallIncidentsResult:
        """Synchronous wrapper for :meth:`arecall_incidents`."""
        target_bank_id = bank_id or self.config.bank_id
        query_text = _build_recall_query(query)
        try:
            response = self._client.recall(
                bank_id=target_bank_id,
                query=query_text,
                max_tokens=max_tokens,
                budget=budget,
                tags=tags,
                include_entities=include_entities,
                include_chunks=include_chunks,
            )
            return _normalize_recall_response(target_bank_id, query_text, response)
        except Exception as exc:
            raise _map_hindsight_error(exc, "recall_incidents") from exc

    def reflect_on_incidents(
        self,
        query: str,
        *,
        bank_id: str | None = None,
        context: str | None = None,
        budget: Literal["low", "mid", "high"] = "mid",
        tags: list[str] | None = None,
        include_facts: bool = True,
        response_schema: dict[str, Any] | None = None,
    ) -> ReflectIncidentsResult:
        """Synchronous wrapper for :meth:`areflect_on_incidents`."""
        cleaned_query = query.strip()
        if not cleaned_query:
            raise ValueError("Reflect query must not be empty.")
        target_bank_id = bank_id or self.config.bank_id
        try:
            response = self._client.reflect(
                bank_id=target_bank_id,
                query=cleaned_query,
                budget=budget,
                context=context,
                tags=tags,
                include_facts=include_facts,
                response_schema=response_schema,
            )
            return _normalize_reflect_response(target_bank_id, cleaned_query, response)
        except Exception as exc:
            raise _map_hindsight_error(exc, "reflect_on_incidents") from exc


def ensure_incident_bank(bank_id: str | None = None) -> dict[str, Any]:
    """Create or configure the dedicated cybersecurity investigation memory bank."""
    with HindsightIncidentMemory.from_env() as memory:
        return memory.ensure_bank(bank_id=bank_id)


def retain_incident(
    incident: IncidentMemoryRecord | dict[str, Any],
    *,
    bank_id: str | None = None,
    update_mode: Literal["replace", "append"] = "replace",
    retain_async: bool = False,
    ensure_bank_first: bool = True,
) -> RetainIncidentResult:
    """Retain a cybersecurity incident record in Hindsight using env configuration."""
    with HindsightIncidentMemory.from_env() as memory:
        return memory.retain_incident(
            incident,
            bank_id=bank_id,
            update_mode=update_mode,
            retain_async=retain_async,
            ensure_bank_first=ensure_bank_first,
        )


def recall_incidents(
    query: str | IncidentMemoryRecord | dict[str, Any],
    *,
    bank_id: str | None = None,
    max_tokens: int = 2048,
    budget: Literal["low", "mid", "high"] = "mid",
    tags: list[str] | None = None,
    include_entities: bool = True,
    include_chunks: bool = False,
) -> RecallIncidentsResult:
    """Recall relevant historical incidents from Hindsight using env configuration."""
    with HindsightIncidentMemory.from_env() as memory:
        return memory.recall_incidents(
            query,
            bank_id=bank_id,
            max_tokens=max_tokens,
            budget=budget,
            tags=tags,
            include_entities=include_entities,
            include_chunks=include_chunks,
        )


def reflect_on_incidents(
    query: str,
    *,
    bank_id: str | None = None,
    context: str | None = None,
    budget: Literal["low", "mid", "high"] = "mid",
    tags: list[str] | None = None,
    include_facts: bool = True,
    response_schema: dict[str, Any] | None = None,
) -> ReflectIncidentsResult:
    """Synthesize insights across retained incidents using Hindsight reflect()."""
    with HindsightIncidentMemory.from_env() as memory:
        return memory.reflect_on_incidents(
            query,
            bank_id=bank_id,
            context=context,
            budget=budget,
            tags=tags,
            include_facts=include_facts,
            response_schema=response_schema,
        )
