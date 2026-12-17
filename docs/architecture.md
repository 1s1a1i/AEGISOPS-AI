# AEGISOPS AI Architecture

AEGISOPS AI is a memory-driven cybersecurity incident response MVP built with a clean separation between presentation, API orchestration, LLM reasoning, persistent memory, and operational storage.

---

## System Overview

```text
+-------------------------------------------------------------------+
| React + Tailwind CSS Dashboard (frontend/)                        |
| Overview · Submit · Analysis · Hindsight Intel · History · Health |
+-------------------------------------------------------------------+
                                  | HTTP / JSON (CORS)
                                  v
+-------------------------------------------------------------------+
| FastAPI Backend (backend/main.py, backend/schemas.py)             |
| Validation · Typed Error Mapping · Lifespan Management            |
+-------------------------------------------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
| Response Engine (backend/response_engine.py)                      |
| Orchestrates Recall -> AI Analysis -> SQLite -> Verified Retain   |
+---------------------+------------------------+--------------------+
                      |                        |
                      v                        v
+-----------------------------+  +----------------------------------+
| Hindsight Memory            |  | Groq Incident Analyzer           |
| (backend/hindsight_memory.py|  | (backend/incident_analyzer.py)   |
|  via hindsight-client SDK)  |  |  via AsyncGroq chat completions  |
+-----------------------------+  +----------------------------------+
                      |
                      v
+-------------------------------------------------------------------+
| SQLite Operational Store (data/aegisops.db)                       |
| incidents table · incident_events audit timeline                  |
+-------------------------------------------------------------------+
```

---

## Layer Responsibilities

### 1. Frontend (`frontend/src/`)
- **API Client (`api/client.js`)**: Axios client targeting `http://localhost:8000` (configurable on System Health & Settings) with normalized error extraction.
- **Design System (`index.css`, `components/`)**: Pinkish-white light theme (`#FFFAFC` / `#FFF5F9` / `#FFFFFF` with `#E879A8` and `#D95791` accents), reusable `Button`, `PageHeader`, `Modal`, `StatusBadge`, `AlertBanner`, `Sidebar`, and `TopBar`.
- **Pages (`pages/`)**:
  - `OverviewPage.jsx`: Live KPI cards and Recharts visualizations computed from `GET /incidents/history`.
  - `IncidentSubmitPage.jsx`: Structured form, raw JSON editor, and `.json`/`.log`/`.txt` file upload calling `POST /incidents/analyze`.
  - `AnalysisResultsPage.jsx`: Separates `Observed Evidence`, `AI Hypotheses & Signals`, `Missing Evidence`, `Historical Hindsight Memory Matches`, `Similarities` / `Differences`, safe recommendations, and confidence explanation.
  - `MemoryIntelligencePage.jsx`: Direct `POST /memory/recall`, `POST /memory/reflect`, and `POST /incidents/retain` workflows.
  - `HistoricalRecordsPage.jsx`: Filterable SQLite records table with expandable telemetry and an Audit Timeline modal.
  - `AnalystFeedbackPage.jsx`: Human-in-the-loop verification (`POST /incidents/feedback`) that promotes verified root causes/resolutions to Hindsight.
  - `SystemHealthPage.jsx`: Live diagnostics (`GET /health`) and backend URL settings.

### 2. Backend API (`backend/`)
- **`config.py`**: Loads environment variables (`GROQ_API_KEY`, `GROQ_MODEL`, `HINDSIGHT_BASE_URL`, `HINDSIGHT_API_KEY`, `HINDSIGHT_BANK_ID`, `SQLITE_DB_PATH`, `CORS_ORIGINS`) with secret redaction (`repr=False`).
- **`schemas.py`**: Pydantic v2 request/response contracts with non-empty telemetry validation.
- **`hindsight_memory.py`**: Real `hindsight-client` SDK wrapper (`HindsightIncidentMemory`) supporting async/sync `ensure_bank`, `retain_incident`, `recall_incidents`, `reflect_on_incidents`, and `health_check`.
- **`incident_analyzer.py`**: `GroqIncidentAnalyzer` (`AsyncGroq`) enforcing 10-step SOC triage, strict JSON output, zero fabrication when Hindsight returns empty results, and explicit separation of unconfirmed AI hypotheses from verified facts.
- **`response_engine.py`**: `SQLiteIncidentStore` (with automatic `PRAGMA table_info` column migration) and `ResponseEngine` coordinating end-to-end workflows.
- **`main.py`**: FastAPI app exposing `/incidents/analyze`, `/incidents/retain`, `/memory/recall`, `/memory/reflect`, `/incidents/feedback`, `/incidents/history`, and `/health`.

---

## Epistemic Integrity Rules

1. **Mandatory Hindsight Retrieval**: `analyze_incident` always queries Hindsight before calling Groq.
2. **Zero Historical Fabrication**: `_anchor_historical_matches()` restricts `historical_matches` strictly to real `memory_id`/`incident_id` values returned by Hindsight and clears `similarities` / `is_recurring_pattern` when Hindsight returns empty.
3. **Unconfirmed vs. Verified Separation**: `POST /incidents/analyze` marks `is_ai_conclusion_verified=false` and does not write unconfirmed AI hypotheses into Hindsight. Verified outcomes enter Hindsight only via `POST /incidents/retain` or `POST /incidents/feedback`.
4. **No Destructive Automation**: `recommended_actions.automated_destructive_actions_executed` is always `false`.
