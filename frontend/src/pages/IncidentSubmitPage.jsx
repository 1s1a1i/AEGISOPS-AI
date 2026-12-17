import { FileCode2, FileUp, Plus, Send, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { aegisApi, extractApiError } from '../api/client'
import AlertBanner from '../components/AlertBanner'
import Button from '../components/Button'
import PageHeader from '../components/PageHeader'

const DEMO_SAMPLE_PAYLOAD = {
  incident_id: '',
  title: 'Suspicious SSH Authentication Spike on SERVER-01',
  event_type: 'Suspicious Authentication',
  asset: 'SERVER-01',
  incident_description:
    'Multiple failed SSH login attempts targeting privileged accounts on SERVER-01 followed by a login from an unfamiliar external IP address.',
  structured_evidence: [
    {
      source: 'auth.log',
      detail: '95 failed SSH password attempts for admin on SERVER-01',
      indicator_type: 'host',
      timestamp: '2026-12-16T15:30:00Z',
    },
    {
      source: 'auth.log',
      detail: 'Accepted session from unfamiliar IP 198.51.100.77',
      indicator_type: 'ip',
      timestamp: '2026-12-16T15:32:10Z',
    },
  ],
  observations: ['Repeated failed logins', 'Unusual login location'],
  iocs: ['198.51.100.77', 'SERVER-01'],
  severity_hint: 'high',
  tags: ['ssh', 'authentication'],
  recall_budget: 'mid',
}

export default function IncidentSubmitPage({ onAnalysisComplete }) {
  const [mode, setMode] = useState('form')
  const [incidentId, setIncidentId] = useState('')
  const [title, setTitle] = useState('')
  const [eventType, setEventType] = useState('')
  const [asset, setAsset] = useState('')
  const [severityHint, setSeverityHint] = useState('')
  const [recallBudget, setRecallBudget] = useState('mid')
  const [description, setDescription] = useState('')
  const [rawLogs, setRawLogs] = useState('')
  const [observationsText, setObservationsText] = useState('')
  const [iocsText, setIocsText] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [evidenceRows, setEvidenceRows] = useState([
    { source: '', detail: '', indicator_type: '', timestamp: '' },
  ])
  const [jsonInput, setJsonInput] = useState(
    JSON.stringify(DEMO_SAMPLE_PAYLOAD, null, 2)
  )
  const [uploadedFileName, setUploadedFileName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function applyPayloadToForm(data) {
    setIncidentId(data.incident_id || '')
    setTitle(data.title || '')
    setEventType(data.event_type || '')
    setAsset(data.asset || '')
    setSeverityHint(data.severity_hint || '')
    setRecallBudget(data.recall_budget || 'mid')
    setDescription(data.incident_description || data.event_description || '')
    setRawLogs(data.raw_logs || '')
    setObservationsText(
      Array.isArray(data.observations) ? data.observations.join('\n') : ''
    )
    setIocsText(Array.isArray(data.iocs) ? data.iocs.join(', ') : '')
    setTagsText(Array.isArray(data.tags) ? data.tags.join(', ') : '')
    if (Array.isArray(data.structured_evidence) && data.structured_evidence.length > 0) {
      setEvidenceRows(
        data.structured_evidence.map((item) => ({
          source: item.source || '',
          detail: item.detail || '',
          indicator_type: item.indicator_type || '',
          timestamp: item.timestamp || '',
        }))
      )
    }
    setJsonInput(JSON.stringify(data, null, 2))
  }

  function handleLoadSample() {
    setError('')
    applyPayloadToForm(DEMO_SAMPLE_PAYLOAD)
  }

  async function handleFileUpload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setError('')
    setUploadedFileName(file.name)

    try {
      const content = await file.text()
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(content)
        applyPayloadToForm(parsed)
        setMode('json')
      } else {
        setRawLogs(content)
        if (!description.trim()) {
          setDescription(`Imported security telemetry from ${file.name}`)
        }
        setMode('form')
      }
    } catch (err) {
      setError(`Failed to parse uploaded file "${file.name}": ${err.message}`)
    } finally {
      event.target.value = ''
    }
  }

  function buildFormPayload() {
    const structuredEvidence = evidenceRows
      .filter((row) => row.source.trim() && row.detail.trim())
      .map((row) => ({
        source: row.source.trim(),
        detail: row.detail.trim(),
        ...(row.indicator_type.trim() ? { indicator_type: row.indicator_type.trim() } : {}),
        ...(row.timestamp.trim() ? { timestamp: row.timestamp.trim() } : {}),
      }))

    return {
      ...(incidentId.trim() ? { incident_id: incidentId.trim() } : {}),
      ...(title.trim() ? { title: title.trim() } : {}),
      ...(eventType.trim() ? { event_type: eventType.trim() } : {}),
      ...(asset.trim() ? { asset: asset.trim() } : {}),
      ...(description.trim() ? { incident_description: description.trim() } : {}),
      ...(rawLogs.trim() ? { raw_logs: rawLogs.trim() } : {}),
      structured_evidence: structuredEvidence,
      observations: observationsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      iocs: iocsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      ...(severityHint ? { severity_hint: severityHint } : {}),
      tags: tagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      recall_budget: recallBudget,
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    let payload
    try {
      if (mode === 'json') {
        payload = JSON.parse(jsonInput)
        if (!payload.incident_id) delete payload.incident_id
      } else {
        payload = buildFormPayload()
      }
    } catch (err) {
      setError(`Invalid JSON payload: ${err.message}`)
      return
    }

    setLoading(true)
    try {
      const result = await aegisApi.analyzeIncident(payload)
      onAnalysisComplete(result)
    } catch (err) {
      setError(extractApiError(err))
    } finally {
      setLoading(false)
    }
  }

  function updateEvidenceRow(index, field, value) {
    setEvidenceRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    )
  }

  function addEvidenceRow() {
    setEvidenceRows((prev) => [
      ...prev,
      { source: '', detail: '', indicator_type: '', timestamp: '' },
    ])
  }

  function removeEvidenceRow(index) {
    setEvidenceRows((prev) =>
      prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev
    )
  }

  return (
    <div className="animate-page-enter space-y-6">
      <PageHeader
        eyebrow="Incident Ingestion"
        title="Submit Security Incident for Memory-Driven Analysis"
        description="Retrieves historical precedents from Hindsight and executes Groq AI triage while keeping AI hypotheses clearly separated from observed telemetry."
        actions={
          <>
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#F3DCE7] bg-white px-4 text-xs font-semibold text-[#29232B] shadow-2xs transition hover:border-[#E879A8] hover:bg-[#FFF5F9]">
              <FileUp className="h-4 w-4 text-[#D95791]" />
              Upload .JSON / .LOG / .TXT
              <input
                type="file"
                accept=".json,.txt,.log"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <Button variant="secondary" size="md" onClick={handleLoadSample}>
              <FileCode2 className="h-4 w-4" />
              Load Sample Alert
            </Button>
          </>
        }
      />

      {uploadedFileName && (
        <AlertBanner
          variant="info"
          title="Telemetry File Loaded"
          message={`Imported content from "${uploadedFileName}" into the submission editor.`}
          onDismiss={() => setUploadedFileName('')}
        />
      )}

      {error && (
        <AlertBanner
          variant="error"
          title="Analysis Submission Failed"
          message={error}
          onDismiss={() => setError('')}
        />
      )}

      {/* Mode Switcher */}
      <div className="inline-flex rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-1">
        <button
          type="button"
          onClick={() => setMode('form')}
          className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold transition ${mode === 'form'
            ? 'bg-white text-[#D95791] shadow-xs ring-1 ring-[#F3DCE7]'
            : 'text-[#817681] hover:text-[#29232B]'
            }`}
        >
          Structured Form Input
        </button>
        <button
          type="button"
          onClick={() => {
            if (mode === 'form') {
              setJsonInput(JSON.stringify(buildFormPayload(), null, 2))
            }
            setMode('json')
          }}
          className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold transition ${mode === 'json'
            ? 'bg-white text-[#D95791] shadow-xs ring-1 ring-[#F3DCE7]'
            : 'text-[#817681] hover:text-[#29232B]'
            }`}
        >
          Raw JSON Payload
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {mode === 'json' ? (
          <div className="aegis-card p-6">
            <div className="mb-3 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#29232B]">
                Incident JSON Payload (POST /incidents/analyze)
              </label>
              <span className="text-xs text-[#817681]">
                Supports any valid <code className="text-[#D95791]">IncidentAnalyzeRequest</code> JSON
              </span>
            </div>
            <textarea
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              rows={18}
              spellCheck={false}
              className="aegis-input bg-[#FFF5F9]/50 p-4 font-mono text-xs leading-relaxed"
            />
          </div>
        ) : (
          <div className="aegis-card space-y-6 p-6">
            {/* Section 1: Identity & Context */}
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#29232B]">
                  1. Event Identity &amp; Classification Hints
                </h3>
                <p className="text-xs text-[#817681]">
                  Provide optional identifiers and asset context to improve Hindsight memory matching.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Incident ID <span className="font-normal text-[#817681]">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={incidentId}
                    onChange={(e) => setIncidentId(e.target.value)}
                    placeholder="Auto-generated if blank"
                    className="aegis-input px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Event Type
                  </label>
                  <input
                    type="text"
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    placeholder="e.g. Suspicious Authentication"
                    className="aegis-input px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Affected Asset
                  </label>
                  <input
                    type="text"
                    value={asset}
                    onChange={(e) => setAsset(e.target.value)}
                    placeholder="e.g. SERVER-01"
                    className="aegis-input px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Incident Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Concise alert headline"
                    className="aegis-input px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Severity Hint
                  </label>
                  <select
                    value={severityHint}
                    onChange={(e) => setSeverityHint(e.target.value)}
                    className="aegis-input px-3.5 py-2.5 text-sm"
                  >
                    <option value="">Let Groq AI assess</option>
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Hindsight Recall Budget
                  </label>
                  <select
                    value={recallBudget}
                    onChange={(e) => setRecallBudget(e.target.value)}
                    className="aegis-input px-3.5 py-2.5 text-sm"
                  >
                    <option value="low">Low (fast)</option>
                    <option value="mid">Mid (balanced)</option>
                    <option value="high">High (deep graph)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section 2: Description & Evidence */}
            <div className="space-y-4 border-t border-[#F3DCE7] pt-6">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                  Incident Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what happened, affected hosts, and initial trigger..."
                  className="aegis-input px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <div>
                    <label className="text-xs font-semibold text-[#29232B]">
                      Structured Evidence Artifacts
                    </label>
                    <p className="text-[11px] text-[#817681]">
                      Add log sources, sensor alerts, or indicator artifacts.
                    </p>
                  </div>
                  <Button variant="soft" size="sm" onClick={addEvidenceRow}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Evidence
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {evidenceRows.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-3 md:grid-cols-12"
                    >
                      <input
                        type="text"
                        value={row.source}
                        onChange={(e) => updateEvidenceRow(idx, 'source', e.target.value)}
                        placeholder="Source (e.g. auth.log)"
                        className="aegis-input px-3 py-2 text-xs md:col-span-3"
                      />
                      <input
                        type="text"
                        value={row.detail}
                        onChange={(e) => updateEvidenceRow(idx, 'detail', e.target.value)}
                        placeholder="Observed detail or log line"
                        className="aegis-input px-3 py-2 text-xs md:col-span-5"
                      />
                      <input
                        type="text"
                        value={row.indicator_type}
                        onChange={(e) =>
                          updateEvidenceRow(idx, 'indicator_type', e.target.value)
                        }
                        placeholder="Type (ip/host/hash)"
                        className="aegis-input px-3 py-2 text-xs md:col-span-3"
                      />
                      <button
                        type="button"
                        onClick={() => removeEvidenceRow(idx)}
                        className="inline-flex h-9 items-center justify-center rounded-lg border border-[#F3DCE7] bg-white text-[#817681] transition hover:border-[#f4b9c5] hover:bg-[#fdecef] hover:text-[#E05270] md:col-span-1"
                        aria-label="Remove evidence row"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Observations <span className="font-normal text-[#817681]">(one per line)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={observationsText}
                    onChange={(e) => setObservationsText(e.target.value)}
                    placeholder="Repeated failed logins&#10;Unusual login location"
                    className="aegis-input px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Raw Logs <span className="font-normal text-[#817681]">(optional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={rawLogs}
                    onChange={(e) => setRawLogs(e.target.value)}
                    placeholder="Paste raw syslog, EDR, or firewall lines..."
                    className="aegis-input px-3.5 py-2.5 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Indicators of Compromise <span className="font-normal text-[#817681]">(comma-separated)</span>
                  </label>
                  <input
                    type="text"
                    value={iocsText}
                    onChange={(e) => setIocsText(e.target.value)}
                    placeholder="198.51.100.77, SERVER-01, malicious.example"
                    className="aegis-input px-3.5 py-2.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#29232B]">
                    Tags <span className="font-normal text-[#817681]">(comma-separated)</span>
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="ssh, brute-force, perimeter"
                    className="aegis-input px-3.5 py-2.5 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#F3DCE7] bg-[#FFF5F9] px-5 py-4">
          <p className="flex items-center gap-2 text-xs text-[#817681]">
            <Sparkles className="h-4 w-4 text-[#D95791]" />
            Hindsight memory retrieval runs automatically before Groq reasoning.
          </p>
          <Button type="submit" variant="primary" size="lg" loading={loading}>
            {!loading && <Send className="h-4 w-4" />}
            {loading ? 'Querying Hindsight & Groq AI...' : 'Run Incident Analysis'}
          </Button>
        </div>
      </form>
    </div>
  )
}
