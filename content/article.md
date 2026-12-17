# Building AEGISOPS AI: Memory-Driven Incident Response with Hindsight and Groq

Security Operations Center (SOC) teams face a recurring problem: alerts are investigated in isolation. Even when an organization has seen the same attacker IP, exposed SSH service, or encoded PowerShell pattern weeks earlier, each new triage starts from scratch unless an analyst happens to remember the prior ticket.

For **Hack With Hyderabad 4.0**, we built **AEGISOPS AI** — an MVP cybersecurity incident response assistant that pairs **Hindsight** persistent memory with **Groq** LLM reasoning, **FastAPI**, **SQLite**, and a **React + Tailwind CSS** dashboard.

---

## How the Memory-Driven Loop Works

1. **Recall Before Reasoning (`Hindsight.arecall`)**: When an analyst submits a new alert or log excerpt to `POST /incidents/analyze`, AEGISOPS AI queries its dedicated `aegisops-cyber-incidents` Hindsight bank using semantic, keyword, graph, and temporal retrieval.
2. **Grounded AI Triage (`Groq`)**: `GroqIncidentAnalyzer` analyzes the incoming telemetry alongside the real historical matches returned by Hindsight, returning structured JSON with observed evidence, missing evidence, similarities, differences, risk score, and safe non-destructive containment steps.
3. **Human-in-the-Loop Verification (`POST /incidents/feedback`)**: Unconfirmed AI hypotheses are never treated as verified facts or written back into Hindsight automatically. Once an analyst confirms the root cause and resolution, AEGISOPS AI records the outcome in SQLite and retains it in Hindsight (`update_mode="replace"`).
4. **Compounding Intelligence**: On the next related incident — even after restarting the application — Hindsight surfaces the verified root cause and effective remediation.

---

## Why Epistemic Boundaries Matter in Security AI

- **Zero Historical Fabrication**: If Hindsight returns zero matches, the backend strips any invented similarities and forces `is_recurring_pattern=false`.
- **Safe Containment Only**: The AI reasoning engine recommends read-only investigation checks and analyst-approved containment steps (`automated_destructive_actions_executed=false`).
- **Real Persistence**: Verified in standalone cross-process integration tests against live Hindsight Cloud (`https://api.hindsight.ai`).
