import { Brain, Clock, Database, Search, Sparkles, Tag } from 'lucide-react'
import { useState } from 'react'
import { aegisApi, extractApiError } from '../api/client'
import AlertBanner from '../components/AlertBanner'
import Button from '../components/Button'
import PageHeader from '../components/PageHeader'

export default function MemoryIntelligencePage({ onRetained }) {
  const [recallQuery, setRecallQuery] = useState('')
  const [recallBudget, setRecallBudget] = useState('mid')
  const [recallTags, setRecallTags] = useState('')
  const [recallLoading, setRecallLoading] = useState(false)
  const [recallResult, setRecallResult] = useState(null)

  const [reflectQuery, setReflectQuery] = useState('')
  const [reflectBudget, setReflectBudget] = useState('mid')
  const [reflectLoading, setReflectLoading] = useState(false)
  const [reflectResult, setReflectResult] = useState(null)

  const [retainForm, setRetainForm] = useState({
    incident_id: '',
    event_type: '',
    asset: '',
    severity: 'high',
    status: 'resolved',
    event_description: '',
    evidence: '',
    iocs: '',
    confirmed_root_cause: '',
    resolution: '',
    analyst_feedback: '',
  })
  const [retainLoading, setRetainLoading] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleRecall(e) {
    e.preventDefault()
    if (!recallQuery.trim()) return
    setError('')
    setRecallLoading(true)
    try {
      const tags = recallTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      const data = await aegisApi.recallMemory({
        query: recallQuery.trim(),
        budget: recallBudget,
        ...(tags.length > 0 ? { tags } : {}),
      })
      setRecallResult(data)
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setRecallLoading(false)
    }
  }

  async function handleReflect(e) {
    e.preventDefault()
    if (!reflectQuery.trim()) return
    setError('')
    setReflectLoading(true)
    try {
      const data = await aegisApi.reflectMemory({
        query: reflectQuery.trim(),
        budget: reflectBudget,
      })
      setReflectResult(data)
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setReflectLoading(false)
    }
  }

  async function handleRetainSubmit(e) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setRetainLoading(true)
    try {
      const payload = {
        incident_id: retainForm.incident_id.trim(),
        event_type: retainForm.event_type.trim() || undefined,
        asset: retainForm.asset.trim() || undefined,
        severity: retainForm.severity,
        status: retainForm.status,
        event_description: retainForm.event_description.trim(),
        evidence: retainForm.evidence
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        iocs: retainForm.iocs
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        confirmed_root_cause: retainForm.confirmed_root_cause.trim(),
        resolution: retainForm.resolution.trim(),
        analyst_feedback: retainForm.analyst_feedback.trim() || undefined,
      }
      const res = await aegisApi.retainIncident(payload)
      setSuccess(
        `Retained ${res.incident_id} into Hindsight bank "${res.bank_id}" (items_count=${res.items_count}).`
      )
      setRetainForm({
        incident_id: '',
        event_type: '',
        asset: '',
        severity: 'high',
        status: 'resolved',
        event_description: '',
        evidence: '',
        iocs: '',
        confirmed_root_cause: '',
        resolution: '',
        analyst_feedback: '',
      })
      if (onRetained) onRetained()
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setRetainLoading(false)
    }
  }

  return (
    <div className="animate-page-enter space-y-6">
      <PageHeader
        eyebrow="Persistent Memory Engine"
        title="Hindsight Cybersecurity Memory Intelligence"
        description="Query long-term incident recall, run cross-case reflection synthesis, and retain verified investigation outcomes into your dedicated Hindsight bank."
      />

      {error && (
        <AlertBanner
          variant="error"
          title="Hindsight Memory Error"
          message={error}
          onDismiss={() => setError('')}
        />
      )}
      {success && (
        <AlertBanner
          variant="success"
          title="Memory Retained"
          message={success}
          onDismiss={() => setSuccess('')}
        />
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Recall Panel */}
        <div className="aegis-card overflow-hidden">
          <div className="border-b border-[#F3DCE7] bg-[#FFF5F9] px-6 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3DCE7] bg-white text-[#D95791]">
                <Search className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#29232B]">
                  Hindsight Recall (Semantic, Graph &amp; Temporal)
                </h3>
                <p className="text-xs text-[#817681]">
                  Retrieves stored historical incidents via{' '}
                  <code className="text-[#D95791]">POST /memory/recall</code>
                </p>
              </div>
            </div>
          </div>

          <div className="p-6">
            <form onSubmit={handleRecall} className="space-y-3">
              <input
                type="text"
                required
                value={recallQuery}
                onChange={(e) => setRecallQuery(e.target.value)}
                placeholder="e.g. Suspicious authentication on SERVER-01 or 198.51.100.77"
                className="aegis-input px-3.5 py-2.5 text-sm"
              />
              <div className="flex flex-wrap gap-2.5">
                <select
                  value={recallBudget}
                  onChange={(e) => setRecallBudget(e.target.value)}
                  className="aegis-input w-auto px-3 py-2 text-xs font-medium"
                >
                  <option value="low">Budget: Low</option>
                  <option value="mid">Budget: Mid</option>
                  <option value="high">Budget: High</option>
                </select>
                <input
                  type="text"
                  value={recallTags}
                  onChange={(e) => setRecallTags(e.target.value)}
                  placeholder="Optional tags (comma-separated)"
                  className="aegis-input min-w-44 flex-1 px-3 py-2 text-xs"
                />
                <Button type="submit" variant="primary" size="md" loading={recallLoading}>
                  {!recallLoading && <Brain className="h-4 w-4" />}
                  Recall Memories
                </Button>
              </div>
            </form>

            {recallResult && (
              <div className="mt-5 space-y-3 border-t border-[#F3DCE7] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#817681]">
                  <span>
                    Memory Bank:{' '}
                    <code className="rounded bg-[#FCE7F1] px-2 py-0.5 font-semibold text-[#D95791]">
                      {recallResult.bank_id}
                    </code>
                  </span>
                  <span className="font-semibold text-[#29232B]">
                    {recallResult.total_results} historical item(s)
                  </span>
                </div>

                {recallResult.empty ? (
                  <p className="rounded-xl border border-dashed border-[#F3DCE7] bg-[#FFFAFC] p-4 text-xs text-[#817681]">
                    {recallResult.prompt_context}
                  </p>
                ) : (
                  <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
                    {recallResult.incidents.map((item) => (
                      <div
                        key={item.memory_id}
                        className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9]/75 p-4 text-xs transition hover:border-[#E879A8]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-md bg-white px-2 py-0.5 font-mono font-semibold text-[#D95791] ring-1 ring-[#F3DCE7]">
                            {item.incident_id || item.memory_id}
                          </span>
                          <div className="flex items-center gap-2 text-[11px] text-[#817681]">
                            {item.occurred_start && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {item.occurred_start}
                              </span>
                            )}
                            {item.score != null && (
                              <span className="rounded-full bg-[#FCE7F1] px-2 py-0.5 font-mono font-semibold text-[#D95791]">
                                {item.score.toFixed(3)}
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="mt-2.5 leading-relaxed text-[#29232B]">{item.text}</p>

                        {item.entities?.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {item.entities.map((ent) => (
                              <span
                                key={ent}
                                className="inline-flex items-center gap-1 rounded-md border border-[#F3DCE7] bg-white px-2 py-0.5 font-mono text-[11px] text-[#29232B]"
                              >
                                <Tag className="h-2.5 w-2.5 text-[#E879A8]" />
                                {ent}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Reflect Panel */}
        <div className="aegis-card overflow-hidden">
          <div className="border-b border-[#F3DCE7] bg-[#FFF5F9] px-6 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3DCE7] bg-white text-[#D95791]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#29232B]">
                  Hindsight Reflect (Cross-Incident Synthesis)
                </h3>
                <p className="text-xs text-[#817681]">
                  Synthesizes root causes and proven mitigations via{' '}
                  <code className="text-[#D95791]">POST /memory/reflect</code>
                </p>
              </div>
            </div>
          </div>

          <div className="p-6">
            <form onSubmit={handleReflect} className="space-y-3">
              <textarea
                rows={3}
                required
                value={reflectQuery}
                onChange={(e) => setReflectQuery(e.target.value)}
                placeholder="e.g. What confirmed root causes and resolutions have worked for SERVER-01 authentication incidents?"
                className="aegis-input px-3.5 py-2.5 text-sm"
              />
              <div className="flex items-center justify-between gap-3">
                <select
                  value={reflectBudget}
                  onChange={(e) => setReflectBudget(e.target.value)}
                  className="aegis-input w-auto px-3 py-2 text-xs font-medium"
                >
                  <option value="low">Budget: Low</option>
                  <option value="mid">Budget: Mid</option>
                  <option value="high">Budget: High</option>
                </select>
                <Button type="submit" variant="secondary" size="md" loading={reflectLoading}>
                  {!reflectLoading && <Sparkles className="h-4 w-4" />}
                  Synthesize Insights
                </Button>
              </div>
            </form>

            {reflectResult && (
              <div className="mt-5 space-y-3 border-t border-[#F3DCE7] pt-4">
                <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-4 text-sm leading-relaxed text-[#29232B]">
                  {reflectResult.synthesis}
                </div>
                <p className="text-xs text-[#817681]">
                  Supporting Hindsight facts cited:{' '}
                  <strong className="text-[#D95791]">
                    {reflectResult.supporting_facts_count}
                  </strong>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Retain Verified Outcome Form */}
      <div className="aegis-card overflow-hidden">
        <div className="border-b border-[#F3DCE7] bg-[#FFF5F9] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3DCE7] bg-white text-[#D95791]">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#29232B]">
                Retain Verified Incident Outcome in Hindsight
              </h3>
              <p className="text-xs text-[#817681]">
                Persists confirmed investigations via{' '}
                <code className="text-[#D95791]">POST /incidents/retain</code> so future triage
                benefits from verified outcomes.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleRetainSubmit} className="space-y-4 p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
            <input
              type="text"
              required
              value={retainForm.incident_id}
              onChange={(e) =>
                setRetainForm({ ...retainForm, incident_id: e.target.value })
              }
              placeholder="Incident ID (e.g. INC-001)"
              className="aegis-input px-3 py-2 text-xs font-mono"
            />
            <input
              type="text"
              value={retainForm.event_type}
              onChange={(e) =>
                setRetainForm({ ...retainForm, event_type: e.target.value })
              }
              placeholder="Event Type"
              className="aegis-input px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={retainForm.asset}
              onChange={(e) => setRetainForm({ ...retainForm, asset: e.target.value })}
              placeholder="Asset (e.g. SERVER-01)"
              className="aegis-input px-3 py-2 text-xs"
            />
            <select
              value={retainForm.severity}
              onChange={(e) =>
                setRetainForm({ ...retainForm, severity: e.target.value })
              }
              className="aegis-input px-3 py-2 text-xs"
            >
              <option value="critical">Severity: Critical</option>
              <option value="high">Severity: High</option>
              <option value="medium">Severity: Medium</option>
              <option value="low">Severity: Low</option>
            </select>
            <select
              value={retainForm.status}
              onChange={(e) => setRetainForm({ ...retainForm, status: e.target.value })}
              className="aegis-input px-3 py-2 text-xs"
            >
              <option value="resolved">Status: Resolved</option>
              <option value="contained">Status: Contained</option>
              <option value="closed">Status: Closed</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <textarea
              rows={2}
              required
              value={retainForm.event_description}
              onChange={(e) =>
                setRetainForm({ ...retainForm, event_description: e.target.value })
              }
              placeholder="Verified event description..."
              className="aegis-input px-3.5 py-2 text-xs"
            />
            <textarea
              rows={2}
              value={retainForm.evidence}
              onChange={(e) =>
                setRetainForm({ ...retainForm, evidence: e.target.value })
              }
              placeholder="Evidence items (one per line)..."
              className="aegis-input px-3.5 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <input
              type="text"
              required
              value={retainForm.confirmed_root_cause}
              onChange={(e) =>
                setRetainForm({ ...retainForm, confirmed_root_cause: e.target.value })
              }
              placeholder="Confirmed root cause (required)"
              className="aegis-input px-3.5 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={retainForm.resolution}
              onChange={(e) =>
                setRetainForm({ ...retainForm, resolution: e.target.value })
              }
              placeholder="Applied resolution (required)"
              className="aegis-input px-3.5 py-2 text-xs"
            />
            <input
              type="text"
              value={retainForm.iocs}
              onChange={(e) => setRetainForm({ ...retainForm, iocs: e.target.value })}
              placeholder="IOCs (comma-separated)"
              className="aegis-input px-3.5 py-2 font-mono text-xs"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={retainLoading}>
              Retain Verified Incident in Hindsight
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
