import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileSearch,
  GitCompare,
  HelpCircle,
  MessageSquareCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import Button from '../components/Button'
import PageHeader from '../components/PageHeader'
import { SeverityBadge, StatusBadge, VerificationBadge } from '../components/StatusBadge'

export default function AnalysisResultsPage({
  analysis,
  onNavigateSubmit,
  onOpenFeedback,
}) {
  if (!analysis) {
    return (
      <div className="animate-page-enter space-y-6">
        <PageHeader
          eyebrow="AI Incident Triage"
          title="Incident Analysis Results"
          description="Inspect structured Groq reasoning, observed facts vs AI hypotheses, and Hindsight memory matches."
        />
        <div className="aegis-card border-dashed border-[#E879A8]/50 bg-[#FFF5F9] p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F3DCE7] bg-white shadow-xs">
            <FileSearch className="h-7 w-7 text-[#D95791]" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-[#29232B]">
            No Incident Analysis Selected Yet
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-[#817681]">
            Submit a new security alert or select an analyzed record from Historical
            Incident Records to inspect Hindsight matches, similarities, differences, and
            recommended actions.
          </p>
          <div className="mt-6 flex justify-center">
            <Button variant="primary" onClick={onNavigateSubmit}>
              <FilePlus2 className="h-4 w-4" />
              Go to New Incident Submission
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const cls = analysis.event_classification
  const sev = analysis.severity_assessment
  const rec = analysis.recommended_actions
  const conf = analysis.confidence_explanation

  return (
    <div className="animate-page-enter space-y-6">
      <PageHeader
        eyebrow={`Triage Report · ${analysis.incident_id}`}
        title={cls.title}
        description={`Category: ${cls.category} · Model: ${conf.model}`}
        actions={
          <>
            <Button variant="neutral" onClick={onNavigateSubmit}>
              <FilePlus2 className="h-4 w-4" />
              New Analysis
            </Button>
            <Button
              variant="primary"
              onClick={() => onOpenFeedback(analysis.incident_id)}
            >
              <MessageSquareCheck className="h-4 w-4" />
              Confirm &amp; Submit Feedback
            </Button>
          </>
        }
      />

      {/* Safety / Verification Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#f4d8ad] bg-[#fff9ef] px-5 py-4 shadow-xs">
        <span className="absolute inset-y-0 left-0 w-1 bg-[#E6A23C]" />
        <div className="flex flex-wrap items-center justify-between gap-4 pl-2">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E6A23C]" />
            <div className="text-sm">
              <p className="font-semibold text-[#29232B]">
                AI Analysis Is Unconfirmed — Analyst Verification Required
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5c535d]">
                {conf.fact_vs_hypothesis_note} Automated destructive actions executed:{' '}
                <strong className="font-mono text-[#29232B]">
                  {String(rec.automated_destructive_actions_executed)}
                </strong>
                .
              </p>
            </div>
          </div>
          <Button
            variant="warning"
            size="sm"
            onClick={() => onOpenFeedback(analysis.incident_id)}
          >
            <MessageSquareCheck className="h-3.5 w-3.5" />
            Verify Investigation
          </Button>
        </div>
      </div>

      {/* Executive Summary & Metrics Card */}
      <div className="aegis-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-[#F3DCE7] bg-[#FCE7F1] px-2.5 py-1 font-mono text-xs font-semibold text-[#D95791]">
              {analysis.incident_id}
            </span>
            <SeverityBadge severity={sev.severity} />
            <StatusBadge status={analysis.status} />
            <VerificationBadge verified={analysis.is_ai_conclusion_verified} />
            {sev.is_recurring_pattern && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E879A8]/50 bg-[#FFF5F9] px-2.5 py-0.5 text-xs font-semibold text-[#D95791]">
                <Sparkles className="h-3 w-3" />
                Recurring Pattern Detected
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] px-4 py-2.5 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#817681]">
                Risk Score
              </p>
              <p className="mt-0.5 text-2xl font-bold text-[#D95791]">
                {sev.risk_score}
                <span className="text-xs font-normal text-[#817681]">/100</span>
              </p>
            </div>
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] px-4 py-2.5 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#817681]">
                Confidence
              </p>
              <p className="mt-0.5 text-2xl font-bold text-[#29232B]">
                {Math.round(conf.confidence * 100)}%
              </p>
            </div>
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] px-4 py-2.5 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#817681]">
                Hindsight Hits
              </p>
              <p className="mt-0.5 text-2xl font-bold text-[#29232B]">
                {analysis.historical_cases_found}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-[#F3DCE7] bg-[#FFFAFC] p-4">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#817681]">
            AI Incident Summary
          </p>
          <p className="text-sm leading-relaxed text-[#29232B]">
            {analysis.incident_summary}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9]/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#817681]">
              Affected Assets
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {cls.affected_assets.length > 0 ? (
                cls.affected_assets.map((asset) => (
                  <span
                    key={asset}
                    className="rounded-lg border border-[#F3DCE7] bg-white px-2.5 py-1 font-mono text-xs font-medium text-[#29232B]"
                  >
                    {asset}
                  </span>
                ))
              ) : (
                <span className="text-xs text-[#817681]">None identified</span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9]/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#817681]">
              Extracted IOCs
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {cls.extracted_iocs.length > 0 ? (
                cls.extracted_iocs.map((ioc) => (
                  <span
                    key={ioc}
                    className="rounded-lg border border-[#F3DCE7] bg-[#FCE7F1] px-2.5 py-1 font-mono text-xs font-medium text-[#D95791]"
                  >
                    {ioc}
                  </span>
                ))
              ) : (
                <span className="text-xs text-[#817681]">None extracted</span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9]/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#817681]">
              MITRE ATT&amp;CK Mapping
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {cls.mitre_techniques.length > 0 ? (
                cls.mitre_techniques.map((tech) => (
                  <span
                    key={tech}
                    className="rounded-lg border border-[#F3DCE7] bg-white px-2.5 py-1 font-mono text-xs font-medium text-[#29232B]"
                  >
                    {tech}
                  </span>
                ))
              ) : (
                <span className="text-xs text-[#817681]">Not mapped</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Observed Facts vs AI Hypotheses vs Missing Evidence */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="aegis-card border-t-4 border-t-[#22A06B] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#22A06B]">
              <CheckCircle2 className="h-4 w-4" />
              <h3 className="text-sm font-bold text-[#29232B]">
                Observed Evidence
              </h3>
            </div>
            <span className="rounded-full bg-[#eaf8f1] px-2 py-0.5 text-[10px] font-semibold text-[#22A06B]">
              User Telemetry
            </span>
          </div>
          <p className="mt-1 text-xs text-[#817681]">
            Direct facts submitted in logs and structured artifacts.
          </p>
          <ul className="mt-3.5 space-y-2 text-xs">
            {analysis.observed_evidence.map((item, idx) => (
              <li
                key={idx}
                className="rounded-xl border border-[#bde6d3]/60 bg-[#f6fcf9] px-3 py-2.5 leading-relaxed text-[#29232B]"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="aegis-card border-t-4 border-t-[#E6A23C] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#E6A23C]">
              <AlertTriangle className="h-4 w-4" />
              <h3 className="text-sm font-bold text-[#29232B]">
                AI Hypotheses &amp; Signals
              </h3>
            </div>
            <span className="rounded-full bg-[#fef6e8] px-2 py-0.5 text-[10px] font-semibold text-[#b97718]">
              AI-Generated
            </span>
          </div>
          <p className="mt-1 text-xs text-[#817681]">
            Tentative AI interpretations requiring analyst confirmation.
          </p>
          <div className="mt-3.5 space-y-2 text-xs">
            {cls.suspicious_observations.map((obs, idx) => (
              <div
                key={`obs-${idx}`}
                className="rounded-xl border border-[#F3DCE7] bg-[#FFFAFC] px-3 py-2.5 leading-relaxed text-[#29232B]"
              >
                {obs}
              </div>
            ))}
            {cls.ai_hypotheses.map((hyp, idx) => (
              <div
                key={`hyp-${idx}`}
                className="rounded-xl border border-[#f4d8ad] bg-[#fff9ef] px-3 py-2.5 leading-relaxed text-[#29232B]"
              >
                {hyp}
              </div>
            ))}
          </div>
        </div>

        <div className="aegis-card border-t-4 border-t-[#E879A8] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#D95791]">
              <HelpCircle className="h-4 w-4" />
              <h3 className="text-sm font-bold text-[#29232B]">Missing Evidence</h3>
            </div>
            <span className="rounded-full bg-[#FCE7F1] px-2 py-0.5 text-[10px] font-semibold text-[#D95791]">
              Gaps
            </span>
          </div>
          <p className="mt-1 text-xs text-[#817681]">
            Telemetry artifacts needed to confirm scope and root cause.
          </p>
          <ul className="mt-3.5 space-y-2 text-xs">
            {analysis.missing_evidence.length > 0 ? (
              analysis.missing_evidence.map((item, idx) => (
                <li
                  key={idx}
                  className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] px-3 py-2.5 leading-relaxed text-[#29232B]"
                >
                  {item}
                </li>
              ))
            ) : (
              <li className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] px-3 py-2.5 text-[#817681]">
                No telemetry gaps flagged.
              </li>
            )}
          </ul>
        </div>
      </div>

      {/* Hindsight Historical Memory Section */}
      <div className="aegis-card overflow-hidden border-[#E879A8]/40">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3DCE7] bg-[#FFF5F9] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3DCE7] bg-white text-[#D95791]">
              <Brain className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#29232B]">
                Historical Hindsight Memory Matches
              </h3>
              <p className="text-xs text-[#817681]">
                Retrieved directly from Hindsight persistent memory (kept separate from current facts)
              </p>
            </div>
          </div>
          <span className="rounded-full border border-[#F3DCE7] bg-white px-3 py-1 text-xs font-semibold text-[#D95791]">
            {analysis.historical_matches.length} matched record(s)
          </span>
        </div>

        <div className="space-y-5 p-6">
          {analysis.historical_matches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#F3DCE7] bg-[#FFFAFC] p-5 text-center text-sm text-[#817681]">
              No matching historical incidents were retrieved from Hindsight for this alert.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {analysis.historical_matches.map((match) => (
                <div
                  key={match.memory_id}
                  className="rounded-xl border border-[#F3DCE7] bg-[#FFFAFC] p-4 transition hover:border-[#E879A8]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#FCE7F1] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#D95791]">
                        {match.incident_id || 'Memory Fact'}
                      </span>
                      {match.score != null && (
                        <span className="font-mono text-[11px] text-[#817681]">
                          relevance {match.score.toFixed(3)}
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${match.confirmed_outcome_available
                        ? 'bg-[#eaf8f1] text-[#22A06B]'
                        : 'bg-[#f4eff2] text-[#817681]'
                        }`}
                    >
                      {match.confirmed_outcome_available
                        ? 'Confirmed Outcome'
                        : 'Unconfirmed / Partial Fact'}
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#29232B]">
                    {match.historical_finding}
                  </p>
                  <p className="mt-3 border-t border-[#F3DCE7] pt-2.5 text-[11px] leading-relaxed text-[#817681]">
                    <strong className="text-[#D95791]">Resolution Relevance:</strong>{' '}
                    {match.resolution_relevance}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Similarities & Differences */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9]/70 p-4">
              <div className="flex items-center gap-2 text-[#D95791]">
                <GitCompare className="h-4 w-4" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#29232B]">
                  Similarities to History
                </h4>
              </div>
              <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#29232B]">
                {analysis.similarities.length > 0 ? (
                  analysis.similarities.map((sim, idx) => <li key={idx}>{sim}</li>)
                ) : (
                  <li className="list-none pl-0 text-[#817681]">
                    No similarities (no matching Hindsight incidents).
                  </li>
                )}
              </ul>
            </div>

            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFFAFC] p-4">
              <div className="flex items-center gap-2 text-[#817681]">
                <GitCompare className="h-4 w-4 text-[#E879A8]" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#29232B]">
                  Differences / Novel Factors
                </h4>
              </div>
              <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#29232B]">
                {analysis.differences.length > 0 ? (
                  analysis.differences.map((diff, idx) => <li key={idx}>{diff}</li>)
                ) : (
                  <li className="list-none pl-0 text-[#817681]">None noted.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Recommendations + Confidence & Severity Rationale */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="aegis-card p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3DCE7] bg-[#FCE7F1] text-[#D95791]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#29232B]">
                Safe Investigation &amp; Containment Playbook
              </h3>
              <p className="text-xs text-[#817681]">
                Escalation: <strong className="text-[#29232B]">{rec.escalation_level}</strong> ·
                Owner: <strong className="text-[#29232B]">{rec.recommended_owner}</strong>
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4 text-xs">
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFFAFC] p-4">
              <p className="mb-2 font-bold uppercase tracking-wider text-[#D95791]">
                Safe Investigation Steps (Read-Only)
              </p>
              <ul className="list-disc space-y-1.5 pl-4 leading-relaxed text-[#29232B]">
                {rec.safe_investigation_steps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-4">
              <p className="mb-2 font-bold uppercase tracking-wider text-[#29232B]">
                Safe Containment Steps (Analyst-Approved)
              </p>
              <ul className="list-disc space-y-1.5 pl-4 leading-relaxed text-[#29232B]">
                {rec.safe_containment_steps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="aegis-card p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3DCE7] bg-[#FCE7F1] text-[#D95791]">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#29232B]">
                Risk Rationale &amp; Confidence Explanation
              </h3>
              <p className="text-xs text-[#817681]">
                Transparent scoring justification from Groq reasoning
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4 text-xs">
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFFAFC] p-4">
              <div className="flex items-center justify-between">
                <p className="font-bold text-[#29232B]">Severity Rationale</p>
                <span className="rounded-full bg-[#FCE7F1] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#D95791]">
                  Likelihood: {sev.likelihood} · Impact: {sev.impact}
                </span>
              </div>
              <p className="mt-2 leading-relaxed text-[#5c535d]">{sev.rationale}</p>
            </div>

            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-4">
              <div className="flex items-center justify-between">
                <p className="font-bold text-[#29232B]">Confidence Explanation</p>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#D95791] ring-1 ring-[#F3DCE7]">
                  {Math.round(conf.confidence * 100)}%
                </span>
              </div>
              <p className="mt-2 leading-relaxed text-[#5c535d]">{conf.explanation}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
