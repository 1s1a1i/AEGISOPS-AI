"""Pydantic request and response schemas for the AEGISOPS AI FastAPI backend."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

SeverityLevel = Literal["critical", "high", "medium", "low"]
IncidentStatus = Literal["open", "investigating", "contained", "resolved", "closed"]
MemoryBudget = Literal["low", "mid", "high"]
AnalystVerdict = Literal[
    "confirmed_true_positive",
    "false_positive",
    "needs_more_evidence",
    "mitigated",
]


class StructuredEvidenceItem(BaseModel):
    """Structured evidence artifact submitted with an incident."""

    source: str = Field(
        ...,
        min_length=1,
        description="Log source, sensor, or tool (e.g. auth.log, EDR, firewall)",
    )
    detail: str = Field(
        ...,
        min_length=1,
        description="Observed artifact, log excerpt, or indicator",
    )
    timestamp: str | None = None
    indicator_type: str | None = Field(
        default=None,
        description="Optional indicator category such as ip, domain, hash, account, host, or process",
    )


class IncidentAnalyzeRequest(BaseModel):
    """Input payload for POST /incidents/analyze."""

    incident_id: str | None = Field(
        default=None,
        min_length=1,
        description="Optional incident ID; auto-generated if omitted.",
    )
    title: str | None = None
    event_type: str | None = None
    asset: str | None = None
    incident_description: str | None = Field(
        default=None,
        description="Primary narrative description of the incident.",
    )
    event_description: str | None = Field(
        default=None,
        description="Alias for incident_description.",
    )
    raw_logs: str | None = None
    structured_evidence: list[StructuredEvidenceItem] = Field(default_factory=list)
    observations: list[str] = Field(default_factory=list)
    iocs: list[str] = Field(default_factory=list)
    severity_hint: SeverityLevel | None = None
    tags: list[str] = Field(default_factory=list)
    recall_budget: MemoryBudget = "mid"

    @model_validator(mode="after")
    def _validate_non_empty_telemetry(self) -> "IncidentAnalyzeRequest":
        has_desc = bool(
            (self.incident_description and self.incident_description.strip())
            or (self.event_description and self.event_description.strip())
            or (self.raw_logs and self.raw_logs.strip())
            or self.structured_evidence
            or any(obs.strip() for obs in self.observations)
        )
        if not has_desc:
            raise ValueError(
                "Incident payload must include incident_description, raw_logs, "
                "structured_evidence, or observations."
            )
        return self


class EventClassification(BaseModel):
    """AI classification separated cleanly from observed facts."""

    title: str
    category: str
    affected_assets: list[str] = Field(default_factory=list)
    extracted_iocs: list[str] = Field(default_factory=list)
    suspicious_observations: list[str] = Field(default_factory=list)
    mitre_techniques: list[str] = Field(default_factory=list)
    ai_hypotheses: list[str] = Field(
        default_factory=list,
        description="Unconfirmed AI hypotheses requiring analyst verification.",
    )


class SeverityAssessment(BaseModel):
    """Structured cybersecurity severity and risk evaluation."""

    severity: SeverityLevel
    risk_score: int = Field(..., ge=0, le=100)
    likelihood: Literal["high", "medium", "low"]
    impact: Literal["critical", "high", "medium", "low"]
    is_recurring_pattern: bool = False
    rationale: str


class HistoricalMatch(BaseModel):
    """Real historical incident retrieved from Hindsight (never fabricated)."""

    memory_id: str
    incident_id: str | None = None
    historical_finding: str
    resolution_relevance: str
    confirmed_outcome_available: bool = False
    score: float | None = None


class RecommendedActions(BaseModel):
    """Safe, non-destructive investigation and containment guidance."""

    safe_investigation_steps: list[str] = Field(default_factory=list)
    safe_containment_steps: list[str] = Field(default_factory=list)
    escalation_level: str
    recommended_owner: str
    automated_destructive_actions_executed: bool = False


class ConfidenceExplanation(BaseModel):
    """Confidence score and explicit separation of facts vs hypotheses vs history."""

    confidence: float = Field(..., ge=0.0, le=1.0)
    explanation: str
    verified_fact: bool = False
    fact_vs_hypothesis_note: str
    model: str


class IncidentAnalysisPayload(BaseModel):
    """Structured AI reasoning output matching the required 10-field contract."""

    incident_summary: str
    event_classification: EventClassification
    severity_assessment: SeverityAssessment
    observed_evidence: list[str] = Field(default_factory=list)
    missing_evidence: list[str] = Field(default_factory=list)
    historical_matches: list[HistoricalMatch] = Field(default_factory=list)
    similarities: list[str] = Field(default_factory=list)
    differences: list[str] = Field(default_factory=list)
    recommended_actions: RecommendedActions
    confidence_explanation: ConfidenceExplanation


class IncidentAnalyzeResponse(BaseModel):
    """Structured API response returned by POST /incidents/analyze."""

    incident_id: str
    status: IncidentStatus = "investigating"
    is_ai_conclusion_verified: bool = False
    historical_cases_found: int
    incident_summary: str
    event_classification: EventClassification
    severity_assessment: SeverityAssessment
    observed_evidence: list[str] = Field(default_factory=list)
    missing_evidence: list[str] = Field(default_factory=list)
    historical_matches: list[HistoricalMatch] = Field(default_factory=list)
    similarities: list[str] = Field(default_factory=list)
    differences: list[str] = Field(default_factory=list)
    recommended_actions: RecommendedActions
    confidence_explanation: ConfidenceExplanation
    created_at: str


class IncidentRetainRequest(BaseModel):
    """Payload for POST /incidents/retain (persist verified incident outcome in Hindsight)."""

    incident_id: str = Field(..., min_length=1)
    title: str | None = None
    event_type: str | None = None
    asset: str | None = None
    severity: SeverityLevel = "medium"
    status: IncidentStatus = "resolved"
    event_description: str = Field(..., min_length=1)
    evidence: list[str] = Field(default_factory=list)
    iocs: list[str] = Field(default_factory=list)
    confirmed_root_cause: str = Field(..., min_length=1)
    resolution: str = Field(..., min_length=1)
    analyst_feedback: str | None = None
    tags: list[str] = Field(default_factory=list)


class IncidentRetainResponse(BaseModel):
    """Structured result returned by POST /incidents/retain."""

    success: bool
    incident_id: str
    bank_id: str
    items_count: int
    status: IncidentStatus
    is_verified: bool = True
    retained_at: str


class RecalledMemorySummary(BaseModel):
    """Single memory item retrieved from Hindsight recall()."""

    memory_id: str
    incident_id: str | None = None
    text: str
    fact_type: str | None = None
    context: str | None = None
    entities: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    metadata: dict[str, str] = Field(default_factory=dict)
    occurred_start: str | None = None
    score: float | None = None


class MemoryRecallRequest(BaseModel):
    """Payload for POST /memory/recall."""

    query: str = Field(..., min_length=1)
    budget: MemoryBudget = "mid"
    max_tokens: int = Field(default=2048, ge=256, le=8192)
    tags: list[str] | None = None


class MemoryRecallResponse(BaseModel):
    """Structured response returned by POST /memory/recall."""

    bank_id: str
    query: str
    empty: bool
    total_results: int
    incidents: list[RecalledMemorySummary] = Field(default_factory=list)
    prompt_context: str


class MemoryReflectRequest(BaseModel):
    """Payload for POST /memory/reflect."""

    query: str = Field(..., min_length=1)
    context: str | None = None
    budget: MemoryBudget = "mid"
    tags: list[str] | None = None


class MemoryReflectResponse(BaseModel):
    """Structured response returned by POST /memory/reflect."""

    bank_id: str
    query: str
    empty: bool
    synthesis: str
    supporting_facts_count: int = 0
    supporting_facts: list[dict[str, Any]] = Field(default_factory=list)


class IncidentFeedbackRequest(BaseModel):
    """Payload for POST /incidents/feedback (analyst verification & Hindsight retention)."""

    incident_id: str = Field(..., min_length=1)
    verdict: AnalystVerdict = "confirmed_true_positive"
    status: IncidentStatus = "resolved"
    confirmed_root_cause: str = Field(..., min_length=1)
    resolution: str = Field(..., min_length=1)
    analyst_feedback: str = Field(..., min_length=1)
    analyst_name: str | None = None
    retain_to_hindsight: bool = True


class IncidentFeedbackResponse(BaseModel):
    """Structured response returned by POST /incidents/feedback."""

    incident_id: str
    verdict: AnalystVerdict
    status: IncidentStatus
    is_verified: bool = True
    hindsight_retained: bool
    items_count: int = 0
    updated_at: str


class IncidentTimelineEvent(BaseModel):
    """Audit timeline entry recorded in SQLite."""

    id: int
    incident_id: str
    event_kind: str
    message: str
    created_at: str


class HistoricalIncidentRecord(BaseModel):
    """Stored application incident record returned by GET /incidents/history."""

    incident_id: str
    title: str
    event_type: str
    asset: str | None = None
    severity: SeverityLevel
    status: IncidentStatus
    event_description: str
    evidence: list[str] = Field(default_factory=list)
    iocs: list[str] = Field(default_factory=list)
    mitre_techniques: list[str] = Field(default_factory=list)
    confirmed_root_cause: str | None = None
    resolution: str | None = None
    analyst_feedback: str | None = None
    is_verified: bool = False
    hindsight_retained: bool = False
    analysis: IncidentAnalyzeResponse | None = None
    created_at: str
    updated_at: str
    timeline: list[IncidentTimelineEvent] = Field(default_factory=list)


class IncidentHistoryResponse(BaseModel):
    """Response returned by GET /incidents/history."""

    total: int
    verified_count: int
    retained_count: int
    severity_counts: dict[str, int] = Field(default_factory=dict)
    status_counts: dict[str, int] = Field(default_factory=dict)
    incidents: list[HistoricalIncidentRecord] = Field(default_factory=list)


class HealthComponentStatus(BaseModel):
    """Status of a backend dependency without exposing secrets."""

    configured: bool
    healthy: bool
    detail: str


class HealthResponse(BaseModel):
    """Response returned by GET /health."""

    status: Literal["ok", "degraded"]
    app_name: str
    version: str
    sqlite: HealthComponentStatus
    groq: HealthComponentStatus
    hindsight: HealthComponentStatus
