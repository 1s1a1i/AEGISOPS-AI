import {
  Activity,
  ArrowUpRight,
  Brain,
  CheckCircle2,
  Eye,
  FilePlus2,
  ShieldAlert,
} from 'lucide-react'
import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import Button from '../components/Button'
import Modal from '../components/Modal'
import PageHeader from '../components/PageHeader'
import { SeverityBadge, StatusBadge, VerificationBadge } from '../components/StatusBadge'

const SEVERITY_COLORS = {
  critical: '#E05270',
  high: '#E6A23C',
  medium: '#E879A8',
  low: '#22A06B',
}

const STATUS_COLORS = {
  open: '#E05270',
  investigating: '#E6A23C',
  contained: '#E879A8',
  resolved: '#22A06B',
  closed: '#817681',
}

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  borderColor: '#F3DCE7',
  borderRadius: '12px',
  color: '#29232B',
  boxShadow: '0 8px 24px -6px rgba(41,35,43,0.12)',
  fontSize: '12px',
}

function MetricCard({ title, value, subtitle, icon: Icon, tone = 'pink', loading }) {
  const iconBox =
    tone === 'success'
      ? 'border-[#bde6d3] bg-[#eaf8f1] text-[#22A06B]'
      : tone === 'warning'
      ? 'border-[#f4d8ad] bg-[#fef6e8] text-[#b97718]'
      : 'border-[#F3DCE7] bg-[#FCE7F1] text-[#D95791]'

  return (
    <div className="aegis-card-interactive p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#817681]">
            {title}
          </p>
          {loading ? (
            <div className="mt-3 h-8 w-20 animate-pulse rounded-lg bg-[#FCE7F1]" />
          ) : (
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#29232B]">
              {value}
            </p>
          )}
          <p className="mt-1.5 truncate text-xs text-[#817681]">{subtitle}</p>
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${iconBox}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  )
}

export default function OverviewPage({
  history,
  health,
  loading,
  onNavigate,
  onSelectIncidentAnalysis,
  onSelectIncidentFeedback,
}) {
  const [inspectRecord, setInspectRecord] = useState(null)

  const incidents = history?.incidents || []
  const total = history?.total ?? 0
  const verifiedCount = history?.verified_count ?? 0
  const retainedCount = history?.retained_count ?? 0

  const severityOrder = ['critical', 'high', 'medium', 'low']
  const severityData = severityOrder.map((sev) => ({
    name: sev.toUpperCase(),
    key: sev,
    count: history?.severity_counts?.[sev] || 0,
  }))

  const statusData = Object.entries(history?.status_counts || {}).map(([name, value]) => ({
    name,
    value,
  }))

  const riskSeries = incidents
    .slice(0, 10)
    .reverse()
    .map((item) => ({
      incident_id: item.incident_id,
      risk_score: item.analysis?.severity_assessment?.risk_score ?? 0,
      historical_matches: item.analysis?.historical_cases_found ?? 0,
    }))

  return (
    <div className="animate-page-enter space-y-6">
      <PageHeader
        eyebrow="Security Operations Overview"
        title="Incident Intelligence & Memory Posture"
        description="Real-time metrics computed directly from live SQLite incident records, Groq triage analyses, and Hindsight memory retention."
        actions={
          <>
            <Button variant="secondary" onClick={() => onNavigate('memory')}>
              <Brain className="h-4 w-4" />
              Hindsight Intel
            </Button>
            <Button variant="primary" onClick={() => onNavigate('submit')}>
              <FilePlus2 className="h-4 w-4" />
              Submit Incident
            </Button>
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          title="Recorded Incidents"
          value={total}
          subtitle="Live SQLite operational store"
          icon={ShieldAlert}
          tone="pink"
          loading={loading && !history}
        />
        <MetricCard
          title="Analyst Verified"
          value={verifiedCount}
          subtitle={
            total > 0
              ? `${Math.round((verifiedCount / total) * 100)}% human-verified`
              : 'Awaiting analyst confirmations'
          }
          icon={CheckCircle2}
          tone="success"
          loading={loading && !history}
        />
        <MetricCard
          title="Retained in Hindsight"
          value={retainedCount}
          subtitle="Persisted in cyber memory bank"
          icon={Brain}
          tone="pink"
          loading={loading && !history}
        />
        <MetricCard
          title="System Readiness"
          value={health ? (health.status === 'ok' ? 'ONLINE' : 'DEGRADED') : 'CHECKING'}
          subtitle={
            health
              ? `Hindsight: ${health.hindsight.healthy ? 'OK' : 'Issue'} · Groq: ${
                  health.groq.healthy ? 'Ready' : 'Unset'
                }`
              : 'Checking backend dependencies'
          }
          icon={Activity}
          tone={health?.status === 'ok' ? 'success' : 'warning'}
          loading={loading && !health}
        />
      </div>

      {total === 0 ? (
        <div className="aegis-card border-dashed border-[#E879A8]/50 bg-[#FFF5F9] p-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F3DCE7] bg-white shadow-xs">
            <Brain className="h-7 w-7 text-[#D95791]" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-[#29232B]">
            No Recorded Incidents in Local Store Yet
          </h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[#817681]">
            All statistics on this dashboard come from live backend data via{' '}
            <code className="rounded bg-[#FCE7F1] px-1.5 py-0.5 text-xs text-[#D95791]">
              GET /incidents/history
            </code>
            . Submit an alert to analyze with Groq + Hindsight, or query retained memories.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="primary" onClick={() => onNavigate('submit')}>
              <FilePlus2 className="h-4 w-4" />
              Analyze New Incident
            </Button>
            <Button variant="secondary" onClick={() => onNavigate('memory')}>
              <Brain className="h-4 w-4" />
              Explore Hindsight Memory
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="aegis-card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#29232B]">
                    Severity Distribution
                  </h3>
                  <p className="text-xs text-[#817681]">
                    Recorded incidents by assessed severity
                  </p>
                </div>
                <span className="rounded-full bg-[#FCE7F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#D95791]">
                  {total} total
                </span>
              </div>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={severityData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3DCE7" />
                    <XAxis dataKey="name" stroke="#817681" fontSize={12} tickLine={false} />
                    <YAxis
                      allowDecimals={false}
                      stroke="#817681"
                      fontSize={12}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Incidents" radius={[8, 8, 0, 0]}>
                      {severityData.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={SEVERITY_COLORS[entry.key] || '#E879A8'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="aegis-card p-5">
              <div>
                <h3 className="text-sm font-bold text-[#29232B]">
                  Investigation Status
                </h3>
                <p className="text-xs text-[#817681]">
                  Workflow breakdown across SQLite records
                </p>
              </div>
              <div className="mt-4 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={4}
                    >
                      {statusData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={STATUS_COLORS[entry.name] || '#E879A8'}
                        />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-xs">
                {statusData.map((entry) => (
                  <span
                    key={entry.name}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#F3DCE7] bg-[#FFF5F9] px-2.5 py-0.5 text-[#29232B]"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: STATUS_COLORS[entry.name] || '#E879A8' }}
                    />
                    <span className="capitalize">{entry.name}</span>: <strong>{entry.value}</strong>
                  </span>
                ))}
              </div>
            </div>

            <div className="aegis-card p-5">
              <div>
                <h3 className="text-sm font-bold text-[#29232B]">
                  Risk Score Trajectory
                </h3>
                <p className="text-xs text-[#817681]">
                  Recent analyzed incidents (risk score 0-100)
                </p>
              </div>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={riskSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3DCE7" />
                    <XAxis
                      dataKey="incident_id"
                      stroke="#817681"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      stroke="#817681"
                      fontSize={12}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="risk_score"
                      name="Risk Score"
                      fill="#E879A8"
                      radius={[8, 8, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recent Incidents Table */}
          <div className="aegis-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3DCE7] px-6 py-4">
              <div>
                <h3 className="text-sm font-bold text-[#29232B]">
                  Recent Incident Queue
                </h3>
                <p className="text-xs text-[#817681]">
                  Click Inspect for full metadata, or jump directly to AI Analysis / Analyst Feedback
                </p>
              </div>
              <Button variant="soft" size="sm" onClick={() => onNavigate('history')}>
                View All Records
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#F3DCE7] bg-[#FFF5F9] text-[11px] font-semibold uppercase tracking-wider text-[#817681]">
                  <tr>
                    <th className="px-6 py-3">Incident ID</th>
                    <th className="px-4 py-3">Title &amp; Category</th>
                    <th className="px-4 py-3">Asset</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Verification</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3DCE7]">
                  {incidents.slice(0, 8).map((inc) => (
                    <tr
                      key={inc.incident_id}
                      className="transition-colors hover:bg-[#FFF5F9]/70"
                    >
                      <td className="px-6 py-3.5 font-mono text-xs font-semibold text-[#D95791]">
                        {inc.incident_id}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#29232B]">{inc.title}</p>
                        <p className="text-xs text-[#817681]">{inc.event_type}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#29232B]">
                        {inc.asset || '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <SeverityBadge severity={inc.severity} />
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={inc.status} />
                      </td>
                      <td className="px-4 py-3.5">
                        <VerificationBadge verified={inc.is_verified} />
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <Button
                            variant="neutral"
                            size="sm"
                            onClick={() => setInspectRecord(inc)}
                          >
                            <Eye className="h-3.5 w-3.5 text-[#817681]" />
                            Inspect
                          </Button>
                          {inc.analysis && (
                            <Button
                              variant="soft"
                              size="sm"
                              onClick={() => onSelectIncidentAnalysis(inc.analysis)}
                            >
                              Analysis
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => onSelectIncidentFeedback(inc.incident_id)}
                          >
                            Feedback
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Incident Quick-Inspect Modal */}
      <Modal
        open={Boolean(inspectRecord)}
        onClose={() => setInspectRecord(null)}
        title={inspectRecord ? `${inspectRecord.incident_id} — ${inspectRecord.title}` : ''}
        subtitle={
          inspectRecord
            ? `${inspectRecord.event_type} · Asset: ${inspectRecord.asset || 'Unspecified'}`
            : ''
        }
        footer={
          inspectRecord && (
            <>
              <Button variant="neutral" size="sm" onClick={() => setInspectRecord(null)}>
                Close
              </Button>
              {inspectRecord.analysis && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const payload = inspectRecord.analysis
                    setInspectRecord(null)
                    onSelectIncidentAnalysis(payload)
                  }}
                >
                  Open AI Analysis
                </Button>
              )}
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const id = inspectRecord.incident_id
                  setInspectRecord(null)
                  onSelectIncidentFeedback(id)
                }}
              >
                Analyst Feedback
              </Button>
            </>
          )
        }
      >
        {inspectRecord && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <SeverityBadge severity={inspectRecord.severity} />
              <StatusBadge status={inspectRecord.status} />
              <VerificationBadge verified={inspectRecord.is_verified} />
            </div>

            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-4">
              <p className="font-semibold uppercase tracking-wider text-[#817681]">
                Event Description
              </p>
              <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-[#29232B]">
                {inspectRecord.event_description}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#F3DCE7] bg-white p-3.5">
                <p className="font-semibold text-[#817681]">Confirmed Root Cause</p>
                <p className="mt-1 text-[#29232B]">
                  {inspectRecord.confirmed_root_cause || 'Pending analyst verification'}
                </p>
              </div>
              <div className="rounded-xl border border-[#F3DCE7] bg-white p-3.5">
                <p className="font-semibold text-[#817681]">Resolution</p>
                <p className="mt-1 text-[#29232B]">
                  {inspectRecord.resolution || 'Pending remediation'}
                </p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
