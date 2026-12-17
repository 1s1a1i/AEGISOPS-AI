"""Groq-powered cybersecurity AI reasoning engine for AEGISOPS AI.

Performs 10-step incident reasoning grounded strictly in submitted telemetry
and real historical cases retrieved from Hindsight. Never fabricates prior
incidents, never claims a remediation succeeded unless confirmed in Hindsight
outcomes, and never executes destructive security actions.
"""

from __future__ import annotations

import json
from typing import Any

from groq import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AsyncGroq,
    AuthenticationError,
    GroqError,
    RateLimitError,
)
from pydantic import ValidationError

from config import Settings
from hindsight_memory import (
    HindsightIncidentMemory,
    IncidentMemoryRecord,
    RecallIncidentsResult,
)
from schemas import (
    ConfidenceExplanation,
    EventClassification,
    HistoricalMatch,
    IncidentAnalysisPayload,
    IncidentAnalyzeRequest,
    RecommendedActions,
    SeverityAssessment,
)

SYSTEM_PROMPT = """You are AEGISOPS AI, a cybersecurity incident analysis assistant.

For every incident, follow these steps strictly:
1. Understand the provided security event.
2. Identify suspicious observations.
3. Classify the incident based ONLY on available evidence.
4. Identify missing evidence needed for confirmation.
5. Compare current evidence with the real historical incidents provided from Hindsight.
6. Identify concrete similarities and differences.
7. Explain whether historical resolutions may be relevant—ONLY claim a remediation succeeded if the Hindsight record explicitly shows a confirmed outcome.
8. Recommend safe, non-destructive investigation and containment steps.
9. Clearly separate observed facts, unconfirmed AI hypotheses, and historical findings.

CRITICAL INTEGRITY RULES:
- NEVER invent, fabricate, or extrapolate historical incidents. If Hindsight returned 0 memories, set "historical_matches": [] and "similarities": [], and set "is_recurring_pattern": false.
- NEVER claim an automated destructive action was executed.
- Return ONLY valid JSON matching the exact schema below (no markdown fences).

Required JSON schema:
{
  "incident_summary": "concise summary of the submitted security event",
  "event_classification": {
    "title": "short incident title",
    "category": "e.g. Suspicious Authentication, Malware Execution, Lateral Movement, Data Exfiltration",
    "affected_assets": ["host or account identifiers observed in input"],
    "extracted_iocs": ["IPs, domains, hashes, URLs, accounts, processes observed in input"],
    "suspicious_observations": ["specific suspicious behaviors identified"],
    "mitre_techniques": ["e.g. T1110 - Brute Force"],
    "ai_hypotheses": ["clearly labeled UNCONFIRMED AI hypotheses requiring analyst verification"]
  },
  "severity_assessment": {
    "severity": "critical | high | medium | low",
    "risk_score": 0 to 100,
    "likelihood": "high | medium | low",
    "impact": "critical | high | medium | low",
    "is_recurring_pattern": true or false,
    "rationale": "evidence-based severity justification"
  },
  "observed_evidence": ["strictly observed facts directly from submitted telemetry/evidence"],
  "missing_evidence": ["logs, artifacts, or context missing to confirm scope or root cause"],
  "historical_matches": [
    {
      "memory_id": "exact memory_id from Hindsight Historical Memory",
      "incident_id": "exact incident_id from Hindsight Historical Memory or null",
      "historical_finding": "factual summary of the retrieved Hindsight memory",
      "resolution_relevance": "whether and why past resolution may apply, noting if outcome is confirmed or unconfirmed",
      "confirmed_outcome_available": true or false
    }
  ],
  "similarities": ["similarities to the retrieved Hindsight incidents; [] if none retrieved"],
  "differences": ["differences vs retrieved Hindsight incidents, or novel attributes"],
  "recommended_actions": {
    "safe_investigation_steps": ["read-only/non-destructive verification steps"],
    "safe_containment_steps": ["safe containment recommendations for analyst approval"],
    "escalation_level": "e.g. P2 - Urgent SOC Escalation",
    "recommended_owner": "e.g. Tier-2 / Tier-3 SOC Analyst"
  },
  "confidence_explanation": {
    "confidence": 0.0 to 1.0,
    "explanation": "why confidence is at this level given observed vs missing evidence and Hindsight matches",
    "fact_vs_hypothesis_note": "explicit distinction between verified telemetry, unconfirmed AI hypotheses, and Hindsight findings"
  }
}"""


class IncidentAnalyzerError(RuntimeError):
    """Base error raised by the Groq incident analyzer."""


class AnalyzerAuthError(IncidentAnalyzerError):
    """Raised when Groq rejects the configured API key."""


class AnalyzerRateLimitError(IncidentAnalyzerError):
    """Raised when Groq rate limits requests."""


class AnalyzerTimeoutError(IncidentAnalyzerError):
    """Raised when Groq request exceeds timeout."""


class AnalyzerConnectionError(IncidentAnalyzerError):
    """Raised when Groq API is unreachable."""


class AnalyzerOutputError(IncidentAnalyzerError):
    """Raised when Groq returns malformed or schema-invalid JSON."""


def collect_observed_evidence(request: IncidentAnalyzeRequest) -> list[str]:
    """Extract factual observed evidence strings directly from the submitted request."""
    observed: list[str] = []
    if request.asset and request.asset.strip():
        observed.append(f"Reported asset: {request.asset.strip()}")
    for ev in request.structured_evidence:
        label = f"[{ev.source.strip()}] {ev.detail.strip()}"
        if ev.indicator_type:
            label += f" ({ev.indicator_type.strip()})"
        if ev.timestamp:
            label += f" @ {ev.timestamp.strip()}"
        observed.append(label)
    for obs in request.observations:
        if obs and obs.strip():
            observed.append(obs.strip())
    for ioc in request.iocs:
        if ioc and ioc.strip():
            observed.append(f"Submitted IOC: {ioc.strip()}")
    if request.raw_logs and request.raw_logs.strip():
        observed.append("Raw log telemetry submitted for inspection.")
    return list(dict.fromkeys(observed))


def compose_event_description(request: IncidentAnalyzeRequest) -> str:
    """Build a unified telemetry narrative from description, structured evidence, and logs."""
    parts: list[str] = []
    primary = request.incident_description or request.event_description
    if primary and primary.strip():
        parts.append(primary.strip())
    if request.event_type and request.event_type.strip():
        parts.append(f"Event Type: {request.event_type.strip()}")
    if request.asset and request.asset.strip():
        parts.append(f"Affected Asset: {request.asset.strip()}")
    if request.structured_evidence:
        ev_lines = []
        for item in request.structured_evidence:
            prefix = f"[{item.source}]"
            if item.indicator_type:
                prefix += f" ({item.indicator_type})"
            if item.timestamp:
                prefix += f" @ {item.timestamp}"
            ev_lines.append(f"- {prefix}: {item.detail.strip()}")
        parts.append("Structured Evidence:\n" + "\n".join(ev_lines))
    clean_obs = [obs.strip() for obs in request.observations if obs.strip()]
    if clean_obs:
        parts.append("Observations:\n" + "\n".join(f"- {obs}" for obs in clean_obs))
    if request.raw_logs and request.raw_logs.strip():
        parts.append(f"Raw Logs:\n{request.raw_logs.strip()}")
    if not parts:
        raise ValueError(
            "Incident payload must include incident_description, raw_logs, "
            "structured_evidence, or observations."
        )
    return "\n\n".join(parts)


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError("Expected a JSON object from Groq.")
    return data


def _map_groq_error(exc: Exception) -> IncidentAnalyzerError:
    if isinstance(exc, IncidentAnalyzerError):
        return exc
    if isinstance(exc, AuthenticationError):
        return AnalyzerAuthError("Groq authentication failed. Verify GROQ_API_KEY.")
    if isinstance(exc, RateLimitError):
        return AnalyzerRateLimitError("Groq API rate limit reached. Retry shortly.")
    if isinstance(exc, APITimeoutError):
        return AnalyzerTimeoutError("Groq incident analysis request timed out.")
    if isinstance(exc, APIConnectionError):
        return AnalyzerConnectionError("Unable to connect to Groq API.")
    if isinstance(exc, APIStatusError):
        return IncidentAnalyzerError(
            f"Groq API returned status {getattr(exc, 'status_code', 'unknown')}."
        )
    if isinstance(exc, GroqError):
        return IncidentAnalyzerError(f"Groq SDK error: {type(exc).__name__}")
    return IncidentAnalyzerError(
        f"Unexpected analyzer failure: {type(exc).__name__}: {exc}"
    )


def _format_hindsight_prompt_block(recalled_memory: RecallIncidentsResult) -> str:
    if recalled_memory.empty:
        return "NO HISTORICAL INCIDENTS FOUND IN HINDSIGHT (total_results=0)."
    lines = []
    for idx, item in enumerate(recalled_memory.incidents, start=1):
        has_resolution = item.metadata.get("has_resolution", "unknown")
        has_root_cause = item.metadata.get("has_root_cause", "unknown")
        status_val = item.metadata.get("status", "unknown")
        lines.append(
            f"[{idx}] memory_id={item.memory_id} | incident_id={item.incident_id or 'unknown'} "
            f"| status={status_val} | has_root_cause={has_root_cause} "
            f"| has_resolution={has_resolution} | score={item.score}\n"
            f"    content: {item.text}"
        )
    return "\n".join(lines)


def _anchor_historical_matches(
    raw_matches: Any,
    recalled_memory: RecallIncidentsResult,
) -> list[HistoricalMatch]:
    """Filter LLM historical_matches strictly to real items returned by Hindsight."""
    if recalled_memory.empty:
        return []

    by_memory_id = {item.memory_id: item for item in recalled_memory.incidents}
    by_incident_id = {
        item.incident_id: item
        for item in recalled_memory.incidents
        if item.incident_id
    }

    anchored: list[HistoricalMatch] = []
    seen_memory_ids: set[str] = set()

    if isinstance(raw_matches, list):
        for entry in raw_matches:
            if not isinstance(entry, dict):
                continue
            mem_id = str(entry.get("memory_id") or "").strip()
            inc_id = str(entry.get("incident_id") or "").strip() or None
            matched_item = by_memory_id.get(mem_id) or (
                by_incident_id.get(inc_id) if inc_id else None
            )
            if matched_item is None or matched_item.memory_id in seen_memory_ids:
                continue
            seen_memory_ids.add(matched_item.memory_id)

            confirmed_outcome = (
                matched_item.metadata.get("has_resolution") == "true"
                and matched_item.metadata.get("status", "").lower() in {"resolved", "closed", "contained"}
            )
            anchored.append(
                HistoricalMatch(
                    memory_id=matched_item.memory_id,
                    incident_id=matched_item.incident_id,
                    historical_finding=str(
                        entry.get("historical_finding") or matched_item.text
                    ).strip(),
                    resolution_relevance=str(
                        entry.get("resolution_relevance")
                        or "Review historical context manually for applicability."
                    ).strip(),
                    confirmed_outcome_available=confirmed_outcome,
                    score=matched_item.score,
                )
            )

    # Ensure recalled Hindsight records are never silently dropped if LLM skipped ids.
    for item in recalled_memory.incidents:
        if item.memory_id in seen_memory_ids:
            continue
        confirmed_outcome = (
            item.metadata.get("has_resolution") == "true"
            and item.metadata.get("status", "").lower() in {"resolved", "closed", "contained"}
        )
        anchored.append(
            HistoricalMatch(
                memory_id=item.memory_id,
                incident_id=item.incident_id,
                historical_finding=item.text,
                resolution_relevance=(
                    "Retrieved from Hindsight memory; verify applicability before applying remediation."
                ),
                confirmed_outcome_available=confirmed_outcome,
                score=item.score,
            )
        )

    return anchored


class GroqIncidentAnalyzer:
    """AI reasoning engine powered by Groq LLMs and mandatory Hindsight retrieval."""

    def __init__(
        self,
        settings: Settings,
        client: AsyncGroq | None = None,
    ) -> None:
        self.settings = settings
        self._client = client

    def _get_client(self) -> AsyncGroq:
        if self._client is None:
            api_key = self.settings.require_groq_api_key()
            self._client = AsyncGroq(
                api_key=api_key,
                timeout=self.settings.groq_timeout_seconds,
            )
        return self._client

    async def aclose(self) -> None:
        """Close the underlying AsyncGroq HTTP client if initialized."""
        if self._client is not None:
            await self._client.close()
            self._client = None

    async def analyze_with_hindsight(
        self,
        request: IncidentAnalyzeRequest,
        memory: HindsightIncidentMemory,
        *,
        incident_id_hint: str | None = None,
    ) -> tuple[IncidentAnalysisPayload, RecallIncidentsResult]:
        """Mandatory pipeline: retrieve Hindsight memory first, then reason with Groq."""
        if memory is None:
            raise ValueError("HindsightIncidentMemory instance is required.")
        description = compose_event_description(request)
        evidence = collect_observed_evidence(request)
        probe = IncidentMemoryRecord(
            incident_id=incident_id_hint or request.incident_id or "INC-QUERY",
            title=request.title,
            event_type=request.event_type,
            asset=request.asset,
            event_description=description,
            evidence=evidence or None,
            iocs=request.iocs,
        )
        recalled = await memory.arecall_incidents(probe, budget=request.recall_budget)
        payload = await self.analyze_incident(request, recalled)
        return payload, recalled

    async def analyze_incident(
        self,
        request: IncidentAnalyzeRequest,
        recalled_memory: RecallIncidentsResult,
    ) -> IncidentAnalysisPayload:
        """Analyze an incident with Groq using real RecallIncidentsResult from Hindsight."""
        if not isinstance(recalled_memory, RecallIncidentsResult):
            raise TypeError(
                "recalled_memory must be a real RecallIncidentsResult from Hindsight."
            )

        client = self._get_client()
        description = compose_event_description(request)
        factual_evidence = collect_observed_evidence(request)

        user_prompt = (
            f"### Submitted Security Event\n"
            f"- Title Hint: {request.title or 'Not provided'}\n"
            f"- Event Type Hint: {request.event_type or 'Not provided'}\n"
            f"- Asset Hint: {request.asset or 'Not provided'}\n"
            f"- Severity Hint: {request.severity_hint or 'Not provided'}\n"
            f"- Known IOCs: {', '.join(request.iocs) if request.iocs else 'None provided'}\n"
            f"- Tags: {', '.join(request.tags) if request.tags else 'None'}\n\n"
            f"### Telemetry & Structured Evidence\n{description}\n\n"
            f"### Real Hindsight Historical Memory (total_results={recalled_memory.total_results})\n"
            f"{_format_hindsight_prompt_block(recalled_memory)}"
        )

        try:
            completion = await client.chat.completions.create(
                model=self.settings.groq_model,
                temperature=0.1,
                response_format={"type": "json_object"},
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ],
            )
        except Exception as exc:
            raise _map_groq_error(exc) from exc

        raw_content = ""
        if completion.choices and completion.choices[0].message:
            raw_content = completion.choices[0].message.content or ""

        if not raw_content.strip():
            raise AnalyzerOutputError("Groq returned an empty analysis response.")

        try:
            parsed = _extract_json_object(raw_content)
        except Exception as exc:
            raise AnalyzerOutputError(
                f"Groq returned invalid JSON during incident analysis: {exc}"
            ) from exc

        raw_cls = parsed.get("event_classification")
        raw_sev = parsed.get("severity_assessment")
        raw_rec = parsed.get("recommended_actions")
        raw_conf = parsed.get("confidence_explanation")
        if not all(
            isinstance(section, dict)
            for section in (raw_cls, raw_sev, raw_rec, raw_conf)
        ):
            raise AnalyzerOutputError(
                "Groq analysis JSON missing required structured sections."
            )

        extracted_iocs = list(
            dict.fromkeys(
                [str(x).strip() for x in raw_cls.get("extracted_iocs", []) if str(x).strip()]
                + [x.strip() for x in request.iocs if x.strip()]
            )
        )
        affected_assets = list(
            dict.fromkeys(
                [str(x).strip() for x in raw_cls.get("affected_assets", []) if str(x).strip()]
                + ([request.asset.strip()] if request.asset and request.asset.strip() else [])
            )
        )

        llm_observed = [
            str(x).strip()
            for x in parsed.get("observed_evidence", [])
            if str(x).strip()
        ]
        observed_evidence = list(dict.fromkeys([*factual_evidence, *llm_observed]))
        missing_evidence = [
            str(x).strip()
            for x in parsed.get("missing_evidence", [])
            if str(x).strip()
        ]

        historical_matches = _anchor_historical_matches(
            parsed.get("historical_matches"), recalled_memory
        )
        similarities = [
            str(s).strip() for s in parsed.get("similarities", []) if str(s).strip()
        ]
        differences = [
            str(d).strip() for d in parsed.get("differences", []) if str(d).strip()
        ]

        if recalled_memory.empty:
            historical_matches = []
            similarities = []
            raw_sev["is_recurring_pattern"] = False
            if not differences:
                differences = [
                    "No matching historical incidents were found in Hindsight memory for comparison."
                ]

        try:
            classification = EventClassification(
                title=str(raw_cls.get("title") or request.title or "Security Incident"),
                category=str(
                    raw_cls.get("category") or request.event_type or "Security Alert"
                ),
                affected_assets=affected_assets,
                extracted_iocs=extracted_iocs,
                suspicious_observations=[
                    str(s).strip()
                    for s in raw_cls.get("suspicious_observations", [])
                    if str(s).strip()
                ],
                mitre_techniques=[
                    str(t).strip()
                    for t in raw_cls.get("mitre_techniques", [])
                    if str(t).strip()
                ],
                ai_hypotheses=[
                    str(h).strip()
                    for h in raw_cls.get("ai_hypotheses", [])
                    if str(h).strip()
                ],
            )
            severity_assessment = SeverityAssessment(**raw_sev)
            recommended_actions = RecommendedActions(
                safe_investigation_steps=[
                    str(s).strip()
                    for s in raw_rec.get("safe_investigation_steps", [])
                    if str(s).strip()
                ],
                safe_containment_steps=[
                    str(s).strip()
                    for s in raw_rec.get("safe_containment_steps", [])
                    if str(s).strip()
                ],
                escalation_level=str(
                    raw_rec.get("escalation_level") or "Standard SOC Triage"
                ),
                recommended_owner=str(
                    raw_rec.get("recommended_owner") or "SOC Analyst"
                ),
                automated_destructive_actions_executed=False,
            )
            confidence_explanation = ConfidenceExplanation(
                confidence=float(raw_conf["confidence"]),
                explanation=str(raw_conf.get("explanation") or "").strip(),
                verified_fact=False,
                fact_vs_hypothesis_note=str(
                    raw_conf.get("fact_vs_hypothesis_note")
                    or "Observed evidence comes from submitted telemetry; AI classifications and hypotheses remain unconfirmed until analyst review."
                ).strip(),
                model=self.settings.groq_model,
            )
            incident_summary = str(parsed.get("incident_summary") or "").strip()
            if not incident_summary or not confidence_explanation.explanation:
                raise ValueError(
                    "incident_summary and confidence_explanation.explanation must be non-empty."
                )

            return IncidentAnalysisPayload(
                incident_summary=incident_summary,
                event_classification=classification,
                severity_assessment=severity_assessment,
                observed_evidence=observed_evidence,
                missing_evidence=missing_evidence,
                historical_matches=historical_matches,
                similarities=similarities,
                differences=differences,
                recommended_actions=recommended_actions,
                confidence_explanation=confidence_explanation,
            )
        except (ValidationError, ValueError, KeyError, TypeError) as exc:
            raise AnalyzerOutputError(
                f"Groq analysis JSON missed required fields: {exc}"
            ) from exc
