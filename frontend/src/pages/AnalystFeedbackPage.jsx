import { CheckCircle2, MessageSquareCheck, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { aegisApi, extractApiError } from '../api/client'
import AlertBanner from '../components/AlertBanner'
import Button from '../components/Button'
import PageHeader from '../components/PageHeader'
import { SeverityBadge, StatusBadge } from '../components/StatusBadge'

export default function AnalystFeedbackPage({
  history,
  selectedIncidentId,
  onFeedbackSaved,
}) {
  const incidents = history?.incidents || []
  const [incidentId, setIncidentId] = useState(selectedIncidentId || '')
  const [verdict, setVerdict] = useState('confirmed_true_positive')
  const [status, setStatus] = useState('resolved')
  const [confirmedRootCause, setConfirmedRootCause] = useState('')
  const [resolution, setResolution] = useState('')
  const [analystFeedback, setAnalystFeedback] = useState('')
  const [analystName, setAnalystName] = useState('')
  const [retainToHindsight, setRetainToHindsight] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const selectedRecord = incidents.find((i) => i.incident_id === incidentId)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      const res = await aegisApi.submitFeedback({
        incident_id: incidentId.trim(),
        verdict,
        status,
        confirmed_root_cause: confirmedRootCause.trim(),
        resolution: resolution.trim(),
        analyst_feedback: analystFeedback.trim(),
        ...(analystName.trim() ? { analyst_name: analystName.trim() } : {}),
        retain_to_hindsight: retainToHindsight,
      })
      setSuccess(
        `Feedback recorded for ${res.incident_id} (status=${res.status}, hindsight_retained=${res.hindsight_retained}).`
      )
      if (onFeedbackSaved) await onFeedbackSaved()
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="animate-page-enter space-y-6">
      <PageHeader
        eyebrow="Human-in-the-Loop Verification"
        title="Analyst Feedback & Outcome Confirmation"
        description="Convert unconfirmed AI triage hypotheses into analyst-verified root causes and resolutions, and optionally retain them into Hindsight memory."
      />

      {error && (
        <AlertBanner
          variant="error"
          title="Feedback Submission Failed"
          message={error}
          onDismiss={() => setError('')}
        />
      )}
      {success && (
        <AlertBanner
          variant="success"
          title="Investigation Verified & Retained"
          message={success}
          onDismiss={() => setSuccess('')}
        />
      )}

      <div className="aegis-card overflow-hidden">
        <div className="border-b border-[#F3DCE7] bg-[#FFF5F9] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3DCE7] bg-white text-[#D95791]">
              <MessageSquareCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#29232B]">
                Submit Analyst Verification &amp; Feedback
              </h3>
              <p className="text-xs text-[#817681]">
                Persists verified findings via{' '}
                <code className="text-[#D95791]">POST /incidents/feedback</code>
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                Select Recorded Incident
              </label>
              <select
                value={incidentId}
                onChange={(e) => setIncidentId(e.target.value)}
                className="aegis-input px-3.5 py-2.5 text-sm"
              >
                <option value="">-- Choose an incident or enter ID manually --</option>
                {incidents.map((inc) => (
                  <option key={inc.incident_id} value={inc.incident_id}>
                    {inc.incident_id} — {inc.title} ({inc.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                Incident ID <span className="text-[#E05270]">*</span>
              </label>
              <input
                type="text"
                required
                value={incidentId}
                onChange={(e) => setIncidentId(e.target.value)}
                placeholder="e.g. INC-20261216-..."
                className="aegis-input px-3.5 py-2.5 font-mono text-sm"
              />
            </div>
          </div>

          {selectedRecord && (
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[#D95791]">
                  Selected Context: {selectedRecord.title}
                </p>
                <div className="flex gap-2">
                  <SeverityBadge severity={selectedRecord.severity} />
                  <StatusBadge status={selectedRecord.status} />
                </div>
              </div>
              <p className="mt-2 leading-relaxed text-[#29232B]">
                {selectedRecord.event_description}
              </p>
              {selectedRecord.analysis?.event_classification?.ai_hypotheses?.length > 0 && (
                <p className="mt-2.5 rounded-lg border border-[#f4d8ad] bg-[#fff9ef] px-3 py-2 text-[#29232B]">
                  <strong className="text-[#b97718]">Unconfirmed AI Hypothesis:</strong>{' '}
                  {selectedRecord.analysis.event_classification.ai_hypotheses[0]}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                Analyst Verdict
              </label>
              <select
                value={verdict}
                onChange={(e) => setVerdict(e.target.value)}
                className="aegis-input px-3.5 py-2.5 text-sm"
              >
                <option value="confirmed_true_positive">Confirmed True Positive</option>
                <option value="mitigated">Mitigated</option>
                <option value="needs_more_evidence">Needs More Evidence</option>
                <option value="false_positive">False Positive</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                Updated Incident Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="aegis-input px-3.5 py-2.5 text-sm"
              >
                <option value="resolved">Resolved</option>
                <option value="contained">Contained</option>
                <option value="investigating">Investigating</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                Analyst Name <span className="font-normal text-[#817681]">(optional)</span>
              </label>
              <input
                type="text"
                value={analystName}
                onChange={(e) => setAnalystName(e.target.value)}
                placeholder="e.g. Priya S. (Tier-3 SOC)"
                className="aegis-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
              Confirmed Root Cause <span className="text-[#E05270]">*</span>
            </label>
            <input
              type="text"
              required
              value={confirmedRootCause}
              onChange={(e) => setConfirmedRootCause(e.target.value)}
              placeholder="e.g. Reused admin password on exposed SSH endpoint"
              className="aegis-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
              Verified Resolution / Remediation Taken <span className="text-[#E05270]">*</span>
            </label>
            <input
              type="text"
              required
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              placeholder="e.g. Blocked external IP, reset credentials, enforced SSH key-only auth"
              className="aegis-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
              Analyst Notes &amp; Lessons Learned <span className="text-[#E05270]">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={analystFeedback}
              onChange={(e) => setAnalystFeedback(e.target.value)}
              placeholder="Note whether Hindsight matches helped and any guidance for future similar alerts..."
              className="aegis-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] px-4 py-3.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#29232B]">
              <input
                type="checkbox"
                checked={retainToHindsight}
                onChange={(e) => setRetainToHindsight(e.target.checked)}
                className="h-4 w-4 rounded border-[#F3DCE7] accent-[#E879A8]"
              />
              <ShieldCheck className="h-4 w-4 text-[#D95791]" />
              Retain verified findings and outcome into Hindsight persistent memory
            </label>

            <Button type="submit" variant="primary" size="lg" loading={loading}>
              {!loading && <CheckCircle2 className="h-4 w-4" />}
              Save Verified Feedback
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
