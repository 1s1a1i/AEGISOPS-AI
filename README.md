# AEGISOPS AI

> **Memory-driven cybersecurity incident response platform powered by Hindsight persistent memory and Groq AI reasoning.**

---

## 1. Hackathon Information

- **Event**: Hack With Hyderabad 4.0
- **Track / Focus**: Agentic Cybersecurity & Persistent AI Memory
- **Project**: AEGISOPS AI — SOC Incident Analysis & Institutional Memory Assistant

---

## 2. Problem Statement

Security Operations Center (SOC) analysts routinely investigate alerts in isolation. Even when an organization has previously mitigated the exact same source IP, compromised service account, or attack pattern weeks earlier:

- Standard stateless LLM triage treats every alert as a brand-new event.
- Lessons learned, confirmed root causes, and effective containment steps remain buried in closed tickets.
- Unchecked AI tools can blur raw telemetry with speculation or fabricate historical context when none exists.

---

## 3. Proposed Solution

**AEGISOPS AI** pairs a **Hindsight** persistent memory bank with **Groq** structured LLM reasoning, **FastAPI**, **SQLite**, and a **React + Tailwind CSS** SOC dashboard:

1. **Recall First**: Every incoming incident automatically queries Hindsight (`recall`) for relevant historical cases, indicators of compromise (IOCs), assets, and prior outcomes before AI triage runs.
2. **Evidence-Grounded Triage**: Groq analyzes the submitted telemetry alongside real retrieved Hindsight matches to classify the event, score risk, identify missing evidence, compare similarities/differences, and suggest safe non-destructive steps.
3. **Human-in-the-Loop Verification**: AI conclusions are explicitly flagged as unconfirmed hypotheses (`is_ai_conclusion_verified: false`). Only after a human analyst confirms the root cause and resolution does AEGISOPS AI persist the verified outcome into Hindsight (`retain`), compounding institutional memory for future incidents.

---

## 4. Innovation

- **Mandatory Hindsight Retrieval Gate**: `GroqIncidentAnalyzer.analyze_with_hindsight()` enforces live Hindsight retrieval prior to reasoning rather than relying on stateless prompts or simulated in-memory dictionaries.
- **Zero-Fabrication Guardrails**: `_anchor_historical_matches()` filters AI-referenced historical matches strictly to real `memory_id` / `incident_id` records returned by Hindsight, strips invented similarities when memory is empty, and derives `confirmed_outcome_available` exclusively from verified Hindsight metadata.
- **Strict Fact vs. Hypothesis Separation**: Every analysis separates `observed_evidence`, `missing_evidence`, `ai_hypotheses`, and `historical_matches`, while guaranteeing `automated_destructive_actions_executed: false`.
- **Compounding Cross-Session Learning**: Verified analyst feedback updates the canonical Hindsight document (`update_mode="replace"`), proven in cross-process persistence tests where a fresh Python process recalls incidents retained in an earlier session.

---

## 5. Core Features (Implemented & Tested)

- **7-Page SOC Dashboard (`frontend/`)**:
  - **Overview Dashboard**: Live KPI cards (`Recorded Incidents`, `Analyst Verified`, `Retained in Hindsight`, `System Readiness`), Recharts visualizations (`Severity Distribution`, `Investigation Status`, `Risk Score Trajectory`), Recent Incident Queue table, and quick-inspect modal.
  - **New Incident Submission**: Structured form builder, Raw JSON editor, and `.json` / `.log` / `.txt` file upload with sample payload loader.
  - **Incident Analysis Results**: Risk score & confidence cards, unconfirmed-hypothesis verification banner, 3-column separation (`Observed Evidence` vs `AI Hypotheses & Signals` vs `Missing Evidence`), Hindsight matches, `Similarities` / `Differences`, and safe playbook steps.
  - **Hindsight Memory Intel**: Direct `Recall`, `Reflect` synthesis, and `Retain` outcome forms.
  - **Historical Incident Records**: Searchable/filterable SQLite ledger with expandable incident details and Audit Timeline modal.
  - **Analyst Feedback**: Human verification form (`confirmed_true_positive`, `mitigated`, `needs_more_evidence`, `false_positive`) that updates SQLite and retains outcomes in Hindsight.
  - **System Health & Settings**: Live Hindsight, Groq, and SQLite status diagnostics plus configurable backend URL (`http://localhost:8000` default).
- **FastAPI Backend (`backend/`)**:
  - Input validation via Pydantic v2, CORS configuration for Vite (`localhost:5173`), SQLite operational persistence (`data/aegisops.db`) with automatic schema migration, and typed error mapping (`422`, `429`, `502`, `503`, `504`).

---

## 6. System Architecture

```text
+-------------------------------------------------------------------+
| React + Vite + Tailwind CSS + Recharts Dashboard (frontend/)      |
| Overview · Submit · Analysis · Memory Intel · History · Health    |
+-------------------------------------------------------------------+
                                  | HTTP / JSON (CORS)
                                  v
+-------------------------------------------------------------------+
| FastAPI Backend (backend/main.py, backend/schemas.py)             |
| Validation · Exception Mapping · Lifespan Management              |
+-------------------------------------------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
| Response Engine (backend/response_engine.py)                      |
| Coordinates Recall -> Groq Analysis -> SQLite -> Verified Retain  |
+---------------------+------------------------+--------------------+
                      |                        |
                      v                        v
+-----------------------------+  +----------------------------------+
| Hindsight Memory            |  | Groq Incident Analyzer           |
| (backend/hindsight_memory.py|  | (backend/incident_analyzer.py)   |
|  hindsight-client SDK)      |  |  AsyncGroq chat completions      |
+-----------------------------+  +----------------------------------+
                      |
                      v
+-------------------------------------------------------------------+
| SQLite Operational Store (data/aegisops.db)                       |
| incidents table · incident_events audit timeline                  |
+-------------------------------------------------------------------+
```

For deeper architectural details, see [docs/architecture.md](docs/architecture.md).

---

## 7. Hindsight Memory Integration (`retain`, `recall`, `reflect`)

Implemented in [backend/hindsight_memory.py](backend/hindsight_memory.py) using the official `hindsight-client` (`>=1.3.2`) SDK and a dedicated cybersecurity investigation bank (`aegisops-cyber-incidents` by default, configured via `create_bank` / `acreate_bank` with domain-specific `retain_mission` and `reflect_mission` and multi-strategy retrieval enabled).

1. **`recall` (`recall_incidents` / `arecall_incidents`)**:
   - **When it runs**: Automatically at the start of `POST /incidents/analyze` and on demand via `POST /memory/recall`.
   - **How it helps**: Uses semantic, keyword, graph, and temporal retrieval to surface past incidents sharing the same asset, IP/domain IOCs, or attack behavior so Groq can compare current telemetry against real history.
2. **`retain` (`retain_incident` / `aretain_incident`)**:
   - **When it runs**: Only for confirmed outcomes via `POST /incidents/retain` or `POST /incidents/feedback` (never for unconfirmed AI hypotheses).
   - **How it helps**: Stores `incident_id` (`document_id`), event description, structured evidence, IOCs, `confirmed_root_cause`, `resolution`, and `analyst_feedback` with `update_mode="replace"` and graph entities (`incident_id`, `asset`, `ioc`).
3. **`reflect` (`reflect_on_incidents` / `areflect_on_incidents`)**:
   - **When it runs**: On demand via `POST /memory/reflect` in the **Hindsight Memory Intel** page.
   - **How it helps**: Synthesizes higher-level patterns across accumulated investigations—such as recurring root causes on an asset or which containment steps worked—while citing supporting facts (`based_on`).

See [docs/hindsight-implementation.md](docs/hindsight-implementation.md) for SDK details and error handling.

---

## 8. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React `19.3.1`, Vite `8.4.3`, Tailwind CSS `4.3.5`, Recharts `3.11.3`, Axios `1.22.0`, Lucide React |
| Backend API | Python `3.10+`, FastAPI, Uvicorn, Pydantic v2 |
| AI Reasoning | Groq Python SDK (`groq>=1.0.0`, default model `openai/gpt-oss-120b`) |
| Persistent Memory | Hindsight (`hindsight-client>=1.3.2` — Cloud `https://api.hindsight.ai` or self-hosted `hindsight-api`) |
| Operational Database | SQLite (`data/aegisops.db`) |
| Testing & Linting | `pytest`, `pytest-asyncio`, `httpx`, `oxlint` |

---

## 9. Installation Prerequisites

- **Python**: `3.10+` (tested with `3.10.11`)
- **Node.js & npm**: Node `20+` / npm `10+` (tested with Node `v26.3.0`, npm `11.16.0`)
- **Credentials**:
  - A **Groq API Key** (`GROQ_API_KEY`)
  - A **Hindsight Cloud API Key** (`HINDSIGHT_API_KEY` for `https://api.hindsight.ai`) or a running local `hindsight-api` server (`http://localhost:8888`)

---

## 10. Environment Variable Configuration

Copy `.env.example` (or `backend/.env.example`) to `backend/.env` and configure your credentials. **Never commit `.env` files or expose API keys in frontend code.**

| Variable | Required | Default | Description |
|---|---|---|---|
| `GROQ_API_KEY` | Yes | — | Groq API key for `AsyncGroq` incident reasoning |
| `GROQ_MODEL` | No | `openai/gpt-oss-120b` | Groq model ID available to your key |
| `GROQ_TIMEOUT_SECONDS` | No | `45.0` | Timeout in seconds for Groq requests |
| `HINDSIGHT_BASE_URL` | Yes | `https://api.hindsight.ai` | Hindsight Cloud or self-hosted server URL |
| `HINDSIGHT_API_KEY` | Yes (Cloud) | — | Bearer token required for `api.hindsight.ai` |
| `HINDSIGHT_BANK_ID` | No | `aegisops-cyber-incidents` | Dedicated Hindsight memory bank ID |
| `HINDSIGHT_TIMEOUT_SECONDS` | No | `60.0` | Timeout in seconds for Hindsight requests |
| `CORS_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins |
| `SQLITE_DB_PATH` | No | `<repo>/data/aegisops.db` | SQLite database file path |
| `VITE_API_BASE_URL` | No | `http://localhost:8000` | Frontend default FastAPI URL |

---

## 11. Backend Installation and Startup

```powershell
cd c:\Users\li\AEGISOPS-AI\backend

# Create and activate virtual environment (if not already present)
python -m venv venv
.\venv\Scripts\Activate.ps1

# Install Python dependencies
pip install -r requirements.txt

# Configure environment variables
Copy-Item .env.example .env
# Edit .env and add your GROQ_API_KEY and HINDSIGHT_API_KEY

# Start FastAPI server
uvicorn main:app --host 127.0.0.1 --port 8000
```

Interactive OpenAPI docs are available at `http://127.0.0.1:8000/docs`.

---

## 12. Frontend Installation and Startup

```powershell
cd c:\Users\li\AEGISOPS-AI\frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://localhost:5173` in your browser.

---

## 13. API Endpoint Documentation

| Method | Endpoint | Status Codes | Purpose |
|---|---|---|---|
| `POST` | `/incidents/analyze` | `200`, `422`, `429`, `502`, `503`, `504` | Validates telemetry, recalls Hindsight history, runs Groq analysis, and saves unconfirmed triage in SQLite. |
| `POST` | `/incidents/retain` | `201`, `422`, `502`, `503`, `504` | Retains a confirmed incident investigation and outcome into Hindsight and SQLite. |
| `POST` | `/memory/recall` | `200`, `422`, `502`, `503`, `504` | Queries Hindsight directly for matching historical incidents (`query`, `budget`, `max_tokens`, `tags`). |
| `POST` | `/memory/reflect` | `200`, `422`, `502`, `503`, `504` | Runs Hindsight `reflect()` synthesis across retained incident memories. |
| `POST` | `/incidents/feedback` | `200`, `404`, `422`, `502`, `503`, `504` | Records analyst verdict, confirmed root cause, and resolution in SQLite and retains outcome in Hindsight. |
| `GET` | `/incidents/history` | `200` | Returns SQLite incident records, audit timelines, and aggregate severity/status counts (`?status=&severity=&limit=`). |
| `GET` | `/health` | `200` | Reports SQLite, Groq configuration, and live Hindsight connectivity without exposing credentials. |

---

## 14. Sample Incident Workflow

Use [data/sample_incidents.json](data/sample_incidents.json) or run the end-to-end flow:

1. **Check System Health**: Verify `GET /health` reports `status: "ok"` (`sqlite`, `groq`, and `hindsight` healthy).
2. **Submit Incident #1**: Send `INC-SAMPLE-001` (`Suspicious Authentication` on `SERVER-01` from `198.51.100.77`) via **New Incident Submission** or `POST /incidents/analyze`. Review `observed_evidence`, `ai_hypotheses`, `missing_evidence`, and `recommended_actions`.
3. **Verify & Retain Outcome**: Open **Analyst Feedback** (or `POST /incidents/feedback`) to confirm the root cause and resolution and retain it into Hindsight.
4. **Submit Incident #2**: Submit a related alert targeting `SERVER-01` or `198.51.100.77`. Hindsight `recall` surfaces Incident #1 automatically, populating `historical_matches`, `similarities`, and `differences`.
5. **Query Institutional Memory**: Use **Hindsight Memory Intel** (`Recall` and `Reflect`) to inspect stored lessons learned across incidents.

---

## 15. Testing Instructions

```powershell
# 1. Unit & FastAPI endpoint tests (17 tests)
cd c:\Users\li\AEGISOPS-AI
backend\venv\Scripts\python.exe -m pytest backend\tests\test_hindsight_memory_unit.py backend\tests\test_backend_api.py -v

# 2. Standalone live Hindsight persistence test (retain INC-001 -> fresh subprocess restart -> recall)
backend\venv\Scripts\python.exe backend\tests\test_hindsight_integration.py

# 3. Frontend lint & production build
cd c:\Users\li\AEGISOPS-AI\frontend
npm run lint
npm run build
```

---

## 16. Screenshots

UI screenshots and demo captures are stored under [`screenshots/`](screenshots/). *(Capture screenshots of the running dashboard at `http://localhost:5173` and place them in `screenshots/`—for example `overview.png`, `analysis-results.png`, and `hindsight-memory.png`.)*

---

## 17. Team Contributions

Developed for **Hack With Hyderabad 4.0**:

| Area | Scope Implemented |
|---|---|
| Persistent Memory Layer | Real `hindsight-client` SDK integration (`ensure_bank`, `retain_incident`, `recall_incidents`, `reflect_on_incidents`), error mapping, and cross-process persistence test ([backend/hindsight_memory.py](backend/hindsight_memory.py)) |
| AI Reasoning Engine | Groq 10-step incident reasoning, zero-fabrication historical anchoring, and fact/hypothesis separation ([backend/incident_analyzer.py](backend/incident_analyzer.py)) |
| Backend API & Storage | FastAPI endpoints, Pydantic validation, CORS, and SQLite incident/timeline store ([backend/main.py](backend/main.py), [backend/response_engine.py](backend/response_engine.py), [backend/schemas.py](backend/schemas.py), [backend/config.py](backend/config.py)) |
| SOC Frontend & UX | Pinkish-white light theme SaaS interface with 7 functional pages and Recharts analytics ([frontend/src/](frontend/src/)) |
| Docs & Hackathon Content | Architecture guide, Hindsight implementation reference, sample payloads, and showcase scripts ([docs/](docs/), [content/](content/), [data/](data/)) |

---

## 18. Future Scope *(Planned — Not Yet Implemented)*

The following enhancements are planned beyond the current hackathon MVP:

- **Planned**: Live SIEM / EDR webhook ingestion (Sysmon, Wazuh, Splunk, Microsoft Sentinel) for automated alert streaming.
- **Planned**: Role-based analyst authentication and multi-tenant Hindsight memory banks per SOC team or client environment.
- **Planned**: Exportable PDF / Markdown post-incident executive reports.
- **Planned**: Automated playbook execution adapters with explicit human approval gates (e.g., firewall IP block or EDR host isolation).
