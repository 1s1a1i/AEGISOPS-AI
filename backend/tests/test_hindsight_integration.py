"""Standalone real Hindsight persistence test for AEGISOPS AI.

Executes the 4-step persistence verification against a live Hindsight server:
1. Retain INC-001.
2. Close the client and spawn a brand-new Python process (simulating app restart).
3. Recall the incident in a new request from the restarted process.
4. Verify that INC-001 is returned from Hindsight.

Usage:
    pytest backend/tests/test_hindsight_integration.py -s
    python backend/tests/test_hindsight_integration.py
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from hindsight_memory import HindsightIncidentMemory  # noqa: E402

SAMPLE_INCIDENT = {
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


def run_real_hindsight_persistence_test() -> None:
    """Retain INC-001, close client, restart in a new process, and recall from Hindsight."""
    bank_id = os.getenv("HINDSIGHT_BANK_ID", "aegisops-cyber-incidents")

    # Step 1: Retain the incident and close the client cleanly.
    with HindsightIncidentMemory.from_env() as memory:
        health = memory.health_check()
        print(
            f"[1/4] Connected to Hindsight at {health['base_url']} "
            f"(api_version={health.get('api_version')})"
        )
        retain_res = memory.retain_incident(
            SAMPLE_INCIDENT,
            bank_id=bank_id,
            retain_async=False,
        )
        assert retain_res.success is True, f"Retain failed: {retain_res}"
        print(
            f"[1/4] Retained {retain_res.incident_id} into bank '{retain_res.bank_id}' "
            f"(items_count={retain_res.items_count})"
        )

    print("[2/4] Client closed. Restarting in a fresh Python subprocess...")

    # Step 2 & 3: Start a brand-new Python process with zero shared in-memory state.
    restart_script = (
        "import json, sys; "
        f"sys.path.insert(0, {json.dumps(str(BACKEND_DIR))}); "
        "from hindsight_memory import recall_incidents, reflect_on_incidents; "
        f"res = recall_incidents('Suspicious Authentication on SERVER-01 repeated failed logins', bank_id={json.dumps(bank_id)}); "
        "print(json.dumps(res.model_dump()))"
    )
    proc = subprocess.run(
        [sys.executable, "-c", restart_script],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, (
        f"Restarted recall subprocess failed (code={proc.returncode}):\n{proc.stderr}"
    )

    # Step 4: Verify that INC-001 is returned from Hindsight.
    recalled = json.loads(proc.stdout)
    print(f"[3/4] Fresh-process recall returned {recalled['total_results']} item(s).")
    assert recalled["empty"] is False, "Expected non-empty recall from Hindsight after restart!"

    combined_text = " ".join(item["text"] for item in recalled["incidents"])
    incident_ids = [item.get("incident_id") for item in recalled["incidents"]]
    assert (
        "INC-001" in incident_ids
        or "INC-001" in combined_text
        or "SERVER-01" in combined_text
        or "Simulated credential compromise" in combined_text
    ), f"INC-001 details were not found in recalled Hindsight results: {combined_text}"

    print("[4/4] Verified INC-001 returned from persistent Hindsight memory:")
    print(recalled["prompt_context"])


def test_real_hindsight_retain_restart_and_recall() -> None:
    """Pytest entrypoint for the real Hindsight retain -> restart -> recall test."""
    run_real_hindsight_persistence_test()


if __name__ == "__main__":
    run_real_hindsight_persistence_test()
