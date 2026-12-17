import { ChevronDown, ChevronRight, Database, Eye, Search } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import Button from '../components/Button'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { SeverityBadge, StatusBadge, VerificationBadge } from '../components/StatusBadge'

export default function HistoricalRecordsPage({
  history,
  loading,
  onSelectAnalysis,
  onSelectFeedback,
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [severityFilter, setSeverityFilter] = useState('')
  const [expandedId, setExpandedId] = useState('')
  const [modalRecord, setModalRecord] = useState(null)

  const filtered = useMemo(() => {
    const incidents = history?.incidents || []
    const q = search.trim().toLowerCase()
    return incidents.filter((inc) => {
      if (statusFilter && inc.status !== statusFilter) return false
      if (severityFilter && inc.severity !== severityFilter) return false
      if (!q) return true
      const hay = [
        inc.incident_id,
        inc.title,
        inc.event_type,
        inc.asset || '',
        ...(inc.iocs || []),
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [history, search, statusFilter, severityFilter])

  return (
    <div className="animate-page-enter space-y-6">
      <PageHeader
        eyebrow="Operational Ledger"
        title="Historical Incident Records"
        description="Filterable SQLite investigation history showing verification status, Hindsight retention flags, root causes, and audit timelines."
      />

      {/* Search & Filter Bar */}
      <div className="aegis-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[#817681]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by incident ID, title, asset, or IOC..."
            className="aegis-input py-2 pr-3.5 pl-10 text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-2.5">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="aegis-input w-auto px-3 py-2 text-xs font-medium"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="aegis-input w-auto px-3 py-2 text-xs font-medium"
          >
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="contained">Contained</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>
      </div>

      {loading && !history ? (
        <div className="aegis-card space-y-3 p-6">
          <div className="h-10 animate-pulse rounded-xl bg-[#FCE7F1]/60" />
          <div className="h-14 animate-pulse rounded-xl bg-[#FFF5F9]" />
          <div className="h-14 animate-pulse rounded-xl bg-[#FFF5F9]" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="aegis-card border-dashed border-[#E879A8]/40 bg-[#FFF5F9] p-10 text-center">
          <Database className="mx-auto h-9 w-9 text-[#D95791]" />
          <p className="mt-3 text-sm font-semibold text-[#29232B]">
            No matching incident records found
          </p>
          <p className="mt-1 text-xs text-[#817681]">
            Submit an incident for analysis or retain a confirmed case in Hindsight Memory
            Intel.
          </p>
        </div>
      ) : (
        <div className="aegis-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#F3DCE7] bg-[#FFF5F9] text-[11px] font-semibold uppercase tracking-wider text-[#817681]">
                <tr>
                  <th className="w-10 px-4 py-3.5" />
                  <th className="px-4 py-3.5">Incident ID</th>
                  <th className="px-4 py-3.5">Title &amp; Asset</th>
                  <th className="px-4 py-3.5">Severity</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Verification &amp; Memory</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3DCE7]">
                {filtered.map((inc) => {
                  const expanded = expandedId === inc.incident_id
                  return (
                    <Fragment key={inc.incident_id}>
                      <tr className="transition-colors hover:bg-[#FFF5F9]/75">
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(expanded ? '' : inc.incident_id)
                            }
                            className="rounded-lg p-1 text-[#817681] transition hover:bg-[#FCE7F1] hover:text-[#D95791]"
                            aria-label="Toggle incident details"
                          >
                            {expanded ? (
                              <ChevronDown className="h-4 w-4 text-[#D95791]" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#D95791]">
                          {inc.incident_id}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#29232B]">{inc.title}</p>
                          <p className="text-xs text-[#817681]">
                            {inc.event_type} · Asset: {inc.asset || 'Unspecified'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <SeverityBadge severity={inc.severity} />
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={inc.status} />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <VerificationBadge verified={inc.is_verified} />
                            {inc.hindsight_retained && (
                              <span className="rounded-full border border-[#F3DCE7] bg-[#FCE7F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#D95791]">
                                In Hindsight
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <Button
                              variant="neutral"
                              size="sm"
                              onClick={() => setModalRecord(inc)}
                            >
                              <Eye className="h-3.5 w-3.5 text-[#817681]" />
                              Timeline
                            </Button>
                            {inc.analysis && (
                              <Button
                                variant="soft"
                                size="sm"
                                onClick={() => onSelectAnalysis(inc.analysis)}
                              >
                                View AI Analysis
                              </Button>
                            )}
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => onSelectFeedback(inc.incident_id)}
                            >
                              Analyst Feedback
                            </Button>
                          </div>
                        </td>
                      </tr>

                      {expanded && (
                        <tr className="bg-[#FFFAFC]">
                          <td colSpan={7} className="px-6 py-5 text-xs">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                              <div className="rounded-xl border border-[#F3DCE7] bg-white p-4">
                                <p className="font-semibold uppercase tracking-wider text-[#817681]">
                                  Event Description
                                </p>
                                <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-[#29232B]">
                                  {inc.event_description}
                                </p>
                              </div>

                              <div className="rounded-xl border border-[#F3DCE7] bg-white p-4">
                                <p className="font-semibold uppercase tracking-wider text-[#817681]">
                                  Evidence &amp; IOCs
                                </p>
                                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#29232B]">
                                  {inc.evidence.map((ev, i) => (
                                    <li key={i}>{ev}</li>
                                  ))}
                                </ul>
                                {inc.iocs.length > 0 && (
                                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                                    {inc.iocs.map((ioc) => (
                                      <span
                                        key={ioc}
                                        className="rounded-md bg-[#FCE7F1] px-2 py-0.5 font-mono text-[11px] font-medium text-[#D95791]"
                                      >
                                        {ioc}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                              <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-3.5">
                                <p className="font-semibold text-[#817681]">
                                  Confirmed Root Cause
                                </p>
                                <p className="mt-1 text-[#29232B]">
                                  {inc.confirmed_root_cause || 'Pending analyst verification'}
                                </p>
                              </div>
                              <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-3.5">
                                <p className="font-semibold text-[#817681]">Resolution</p>
                                <p className="mt-1 text-[#29232B]">
                                  {inc.resolution || 'Pending remediation'}
                                </p>
                              </div>
                              <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-3.5">
                                <p className="font-semibold text-[#817681]">
                                  Analyst Feedback
                                </p>
                                <p className="mt-1 text-[#29232B]">
                                  {inc.analyst_feedback || 'None submitted yet'}
                                </p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Timeline Modal */}
      <Modal
        open={Boolean(modalRecord)}
        onClose={() => setModalRecord(null)}
        title={modalRecord ? `${modalRecord.incident_id} — Audit Timeline` : ''}
        subtitle={
          modalRecord
            ? `Updated ${new Date(modalRecord.updated_at).toLocaleString()}`
            : ''
        }
        footer={
          modalRecord && (
            <>
              <Button variant="neutral" size="sm" onClick={() => setModalRecord(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const id = modalRecord.incident_id
                  setModalRecord(null)
                  onSelectFeedback(id)
                }}
              >
                Update Feedback
              </Button>
            </>
          )
        }
      >
        {modalRecord && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-4">
              <p className="font-semibold text-[#29232B]">{modalRecord.title}</p>
              <p className="mt-1 text-[#5c535d]">{modalRecord.event_description}</p>
            </div>

            {modalRecord.timeline?.length > 0 ? (
              <div className="space-y-2.5">
                {modalRecord.timeline.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-[#F3DCE7] bg-white px-3.5 py-2.5"
                  >
                    <span className="font-mono text-[11px] text-[#817681]">
                      {new Date(ev.created_at).toLocaleString()}
                    </span>
                    <span className="rounded-md bg-[#FCE7F1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#D95791]">
                      {ev.event_kind}
                    </span>
                    <span className="text-[#29232B]">{ev.message}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[#817681]">No timeline events recorded.</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
