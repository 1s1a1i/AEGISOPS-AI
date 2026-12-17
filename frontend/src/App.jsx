import { useCallback, useEffect, useState } from 'react'
import { aegisApi, extractApiError } from './api/client'
import AlertBanner from './components/AlertBanner'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import AnalysisResultsPage from './pages/AnalysisResultsPage'
import AnalystFeedbackPage from './pages/AnalystFeedbackPage'
import HistoricalRecordsPage from './pages/HistoricalRecordsPage'
import IncidentSubmitPage from './pages/IncidentSubmitPage'
import MemoryIntelligencePage from './pages/MemoryIntelligencePage'
import OverviewPage from './pages/OverviewPage'
import SystemHealthPage from './pages/SystemHealthPage'

export default function App() {
  const [activePage, setActivePage] = useState('overview')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [health, setHealth] = useState(null)
  const [history, setHistory] = useState(null)
  const [syncing, setSyncing] = useState(false)
  const [globalError, setGlobalError] = useState('')
  const [currentAnalysis, setCurrentAnalysis] = useState(null)
  const [feedbackIncidentId, setFeedbackIncidentId] = useState('')

  const syncLiveState = useCallback(async () => {
    setSyncing(true)
    setGlobalError('')
    try {
      const [healthRes, historyRes] = await Promise.all([
        aegisApi.getHealth(),
        aegisApi.getHistory(),
      ])
      setHealth(healthRes)
      setHistory(historyRes)
    } catch (err) {
      setGlobalError(extractApiError(err))
    } finally {
      setSyncing(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([aegisApi.getHealth(), aegisApi.getHistory()])
      .then(([healthRes, historyRes]) => {
        if (!active) return
        setHealth(healthRes)
        setHistory(historyRes)
      })
      .catch((err) => {
        if (!active) return
        setGlobalError(extractApiError(err))
      })
    return () => {
      active = false
    }
  }, [])

  function handleAnalysisComplete(result) {
    setCurrentAnalysis(result)
    setFeedbackIncidentId(result.incident_id)
    setActivePage('analysis')
    syncLiveState()
  }

  function handleOpenAnalysis(analysisPayload) {
    setCurrentAnalysis(analysisPayload)
    setActivePage('analysis')
  }

  function handleOpenFeedback(incidentId) {
    setFeedbackIncidentId(incidentId)
    setActivePage('feedback')
  }

  return (
    <div className="flex min-h-screen bg-[#FFFAFC] text-[#29232B]">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        health={health}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activePage={activePage}
          health={health}
          history={history}
          refreshing={syncing}
          onRefresh={syncLiveState}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={setActivePage}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
          {globalError && (
            <AlertBanner
              variant="error"
              title="Backend Connection Issue"
              message={globalError}
              onDismiss={() => setGlobalError('')}
            />
          )}

          {activePage === 'overview' && (
            <OverviewPage
              history={history}
              health={health}
              loading={syncing}
              onNavigate={setActivePage}
              onSelectIncidentAnalysis={handleOpenAnalysis}
              onSelectIncidentFeedback={handleOpenFeedback}
            />
          )}

          {activePage === 'submit' && (
            <IncidentSubmitPage onAnalysisComplete={handleAnalysisComplete} />
          )}

          {activePage === 'analysis' && (
            <AnalysisResultsPage
              analysis={currentAnalysis}
              onNavigateSubmit={() => setActivePage('submit')}
              onOpenFeedback={handleOpenFeedback}
            />
          )}

          {activePage === 'memory' && (
            <MemoryIntelligencePage onRetained={syncLiveState} />
          )}

          {activePage === 'history' && (
            <HistoricalRecordsPage
              history={history}
              loading={syncing}
              onSelectAnalysis={handleOpenAnalysis}
              onSelectFeedback={handleOpenFeedback}
            />
          )}

          {activePage === 'feedback' && (
            <AnalystFeedbackPage
              key={feedbackIncidentId || 'manual'}
              history={history}
              selectedIncidentId={feedbackIncidentId}
              onFeedbackSaved={syncLiveState}
            />
          )}

          {activePage === 'health' && (
            <SystemHealthPage
              health={health}
              loading={syncing}
              onRefresh={syncLiveState}
            />
          )}
        </main>
      </div>
    </div>
  )
}
