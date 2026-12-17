# Hindsight Persistent Memory Implementation

AEGISOPS AI uses **Hindsight** via the official `hindsight-client` Python SDK (`>=1.3.2`) in [backend/hindsight_memory.py](../backend/hindsight_memory.py). No in-memory dictionaries, mocks, or simulated memory stores are used in production code.

---

## Configuration

Hindsight connectivity is configured strictly through environment variables loaded by `HindsightConfig.from_env()`:

| Variable | Description | Default |
|---|---|---|
| `HINDSIGHT_BASE_URL` | Hindsight Cloud (`https://api.hindsight.ai`) or self-hosted URL (`http://localhost:8888`) | Required |
| `HINDSIGHT_API_KEY` | Bearer token (required when connecting to `api.hindsight.ai`) | `None` |
| `HINDSIGHT_BANK_ID` | Dedicated memory bank identifier for cybersecurity investigations | `aegisops-cyber-incidents` |
| `HINDSIGHT_TIMEOUT_SECONDS` | Request timeout in seconds | `60.0` |

---

## Dedicated Cybersecurity Memory Bank

`HindsightIncidentMemory.aensure_bank()` / `ensure_bank()` calls `acreate_bank` / `create_bank` with domain-specific missions and multi-strategy retrieval enabled:

- **`retain_mission`**: Guides extraction of `incident_id`, timestamps, affected hosts/accounts, IOCs (IPs, domains, hashes, CVEs, processes, URLs), attack vectors, MITRE ATT&CK techniques, evidence artifacts, confirmed root causes, containment/remediation resolutions, and analyst feedback.
- **`reflect_mission`**: Frames synthesis around recurring attack patterns, false-positive history, and proven remediation guidance.
- **Retrieval flags**: `enable_observations=True`, `enable_text_search=True`, `enable_temporal_retrieval=True`, `enable_graph_retrieval=True`, `enable_reranking=True`.

---

## Core Operations Implemented

### 1. `retain_incident()` / `aretain_incident()`
Formats `IncidentMemoryRecord` into structured investigation content and invokes `client.retain` / `client.aretain` with:
- `document_id=record.incident_id`
- `update_mode="replace"` (so subsequent analyst feedback cleanly updates the canonical incident document)
- Structured `metadata` (`incident_id`, `event_type`, `asset`, `severity`, `status`, `has_root_cause`, `has_resolution`, `has_analyst_feedback`)
- Graph `entities` (`incident_id`, `asset`, and `ioc` items) and searchable `tags`

### 2. `recall_incidents()` / `arecall_incidents()`
Builds a query string from either free text or an incoming `IncidentMemoryRecord` (combining title, event type, asset, description, IOCs, and evidence) and calls `client.recall` / `client.arecall`. Normalizes results into `RecallIncidentsResult` (`empty`, `total_results`, `incidents`, `entities`, and `prompt_context`).

### 3. `reflect_on_incidents()` / `areflect_on_incidents()`
Calls `client.reflect` / `client.areflect` with `include_facts=True` (and optional `response_schema`) to return `ReflectIncidentsResult` with synthesized guidance and cited supporting facts (`based_on`).

---

## Error Handling

`_map_hindsight_error()` translates SDK and transport failures into typed exceptions handled by FastAPI:
- `UnauthorizedException` / `ForbiddenException` -> `HindsightAuthError` (HTTP `502`)
- `asyncio.TimeoutError` / `TimeoutError` / `aiohttp.ServerTimeoutError` -> `HindsightTimeoutError` (HTTP `504`)
- `aiohttp.ClientError` / `ConnectionError` -> `HindsightConnectionError` (HTTP `502`)
- `ApiException` -> `HindsightAPIError` (HTTP `502`)
- Missing/invalid env vars -> `HindsightConfigError` (HTTP `503`)

---

## Standalone Persistence Verification

`backend/tests/test_hindsight_integration.py` verifies real cross-process persistence against live Hindsight:
1. Connects via `HindsightIncidentMemory.from_env()` and checks `/version`.
2. Retains `INC-001` (`Suspicious Authentication` on `SERVER-01`) with `retain_async=False`.
3. Closes the client and launches a fresh Python subprocess with zero shared state.
4. Executes `recall_incidents()` in the new process and asserts `INC-001` details are returned from Hindsight.
