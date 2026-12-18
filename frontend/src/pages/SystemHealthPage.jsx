import { Activity, Brain, Cpu, Database, RefreshCw, Settings2 } from 'lucide-react'
import { useState } from 'react'
import {
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  setApiBaseUrl,
} from '../api/client'
import AlertBanner from '../components/AlertBanner'
import Button from '../components/Button'
import PageHeader from '../components/PageHeader'

function ComponentCard({ title, icon: Icon, status }) {
  const healthy = Boolean(status?.healthy)
  const configured = Boolean(status?.configured)

  return (
    <div className="aegis-card-interactive p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F3DCE7] bg-[#FCE7F1] text-[#D95791]">
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#29232B]">{title}</h3>
            <p className="text-xs text-[#817681]">
              {configured ? 'Configured' : 'Not configured'}
            </p>
          </div>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
            healthy
              ? 'border-[#bde6d3] bg-[#eaf8f1] text-[#22A06B]'
              : 'border-[#f4b9c5] bg-[#fdecef] text-[#E05270]'
          }`}
        >
          {healthy ? 'HEALTHY' : 'UNAVAILABLE'}
        </span>
      </div>
      <p className="mt-4 rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] px-3.5 py-2.5 font-mono text-xs text-[#29232B]">
        {status?.detail || 'Waiting for health check...'}
      </p>
    </div>
  )
}

export default function SystemHealthPage({ health, loading, onRefresh }) {
  const [apiUrlInput, setApiUrlInput] = useState(getApiBaseUrl())
  const [savedMsg, setSavedMsg] = useState('')

  async function handleSaveUrl(e) {
    e.preventDefault()
    const saved = setApiBaseUrl(apiUrlInput)
    setApiUrlInput(saved)
    setSavedMsg(`Backend endpoint updated to ${saved}. Running health check...`)
    await onRefresh()
  }

  async function handleResetUrl() {
    const reset = setApiBaseUrl(DEFAULT_API_BASE_URL)
    setApiUrlInput(reset)
    setSavedMsg(`Reset backend endpoint to ${reset}.`)
    await onRefresh()
  }

  return (
    <div className="animate-page-enter space-y-6">
      <PageHeader
        eyebrow="Diagnostics & Connectivity"
        title="System Health & Backend Settings"
        description="Live verification of Hindsight Memory, Groq LLM configuration, and SQLite operational storage. All API keys remain strictly server-side."
        actions={
          <Button variant="primary" onClick={onRefresh} loading={loading}>
            {!loading && <RefreshCw className="h-4 w-4" />}
            Run Health Check
          </Button>
        }
      />

      {savedMsg && (
        <AlertBanner
          variant="info"
          title="Connection Updated"
          message={savedMsg}
          onDismiss={() => setSavedMsg('')}
        />
      )}

      <div className="aegis-card flex flex-wrap items-center justify-between gap-4 bg-[#FFF5F9] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F3DCE7] bg-white text-[#D95791]">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#29232B]">
              {health?.app_name || 'AEGISOPS AI'} {health?.version || ''}
            </h3>
            <p className="text-xs text-[#817681]">
              Credentials are read exclusively from{' '}
              <code className="rounded bg-white px-1.5 py-0.5 text-[#D95791] ring-1 ring-[#F3DCE7]">
                backend/.env
              </code>{' '}
              and never exposed in browser state.
            </p>
          </div>
        </div>

        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            health?.status === 'ok'
              ? 'border-[#bde6d3] bg-[#eaf8f1] text-[#22A06B]'
              : 'border-[#f4d8ad] bg-[#fef6e8] text-[#b97718]'
          }`}
        >
          Overall Status: {health ? health.status.toUpperCase() : 'CHECKING'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ComponentCard
          title="Hindsight Persistent Memory"
          icon={Brain}
          status={health?.hindsight}
        />
        <ComponentCard
          title="Groq Reasoning Engine"
          icon={Cpu}
          status={health?.groq}
        />
        <ComponentCard
          title="SQLite Operational Store"
          icon={Database}
          status={health?.sqlite}
        />
      </div>

      <div className="aegis-card p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3DCE7] bg-[#FCE7F1] text-[#D95791]">
            <Settings2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#29232B]">
              Backend Connection Settings
            </h3>
            <p className="text-xs text-[#817681]">
              Default same-origin API prefix is{' '}
              <code className="text-[#D95791]">/api</code> (or{' '}
              <code className="text-[#D95791]">http://localhost:8000</code> for direct local backend).
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveUrl} className="mt-4 flex flex-wrap gap-3">
          <input
            type="text"
            required
            value={apiUrlInput}
            onChange={(e) => setApiUrlInput(e.target.value)}
            placeholder="/api or http://localhost:8000"
            className="aegis-input min-w-72 flex-1 px-3.5 py-2.5 font-mono text-sm"
          />
          <Button type="submit" variant="primary">
            Save &amp; Test Connection
          </Button>
          <Button type="button" variant="neutral" onClick={handleResetUrl}>
            Reset Default
          </Button>
        </form>
      </div>
    </div>
  )
}
