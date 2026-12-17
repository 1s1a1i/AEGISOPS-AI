import { Bell, Menu, RefreshCw, ShieldCheck, UserCheck } from 'lucide-react'
import { useState } from 'react'
import { NAV_ITEMS } from '../constants/navigation'
import Button from './Button'

export default function TopBar({
  activePage,
  health,
  history,
  refreshing,
  onRefresh,
  onOpenMobileMenu,
  onNavigate,
}) {
  const [notifOpen, setNotifOpen] = useState(false)
  const current = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0]
  const overallOk = health?.status === 'ok'
  const recentIncidents = (history?.incidents || []).slice(0, 4)

  return (
    <header className="sticky top-0 z-30 border-b border-[#F3DCE7] bg-white/95 px-4 py-3.5 shadow-[0_1px_12px_rgba(217,87,145,0.05)] backdrop-blur sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] text-[#29232B] transition hover:bg-[#FCE7F1] hover:text-[#D95791] lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-[#29232B] sm:text-lg">
              {current.label}
            </h1>
            <p className="hidden truncate text-xs text-[#817681] sm:block">
              {current.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Backend Status Indicator */}
          <button
            type="button"
            onClick={() => onNavigate('health')}
            className="hidden cursor-pointer items-center gap-2 rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] px-3 py-1.5 text-xs transition hover:border-[#E879A8] sm:inline-flex"
            title="Inspect System Health & Settings"
          >
            <span
              className={`h-2 w-2 rounded-full ${health
                ? overallOk
                  ? 'bg-[#22A06B]'
                  : 'bg-[#E6A23C]'
                : 'bg-[#817681]'
                }`}
            />
            <span className="text-[#817681]">
              API:{' '}
              <strong
                className={
                  health
                    ? overallOk
                      ? 'text-[#22A06B]'
                      : 'text-[#b97718]'
                    : 'text-[#817681]'
                }
              >
                {health ? health.status.toUpperCase() : 'CHECKING'}
              </strong>
            </span>
          </button>

          {/* Notifications Bell */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#F3DCE7] bg-white text-[#817681] transition hover:bg-[#FFF5F9] hover:text-[#D95791]"
              aria-label="Recent incident notifications"
            >
              <Bell className="h-4 w-4" />
              {recentIncidents.length > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#E879A8]" />
              )}
            </button>

            {notifOpen && (
              <div className="animate-modal-enter absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-[#F3DCE7] bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-[#F3DCE7] bg-[#FFF5F9] px-4 py-2.5">
                  <span className="text-xs font-semibold text-[#29232B]">
                    Recent Activity
                  </span>
                  <span className="text-[11px] font-medium text-[#D95791]">
                    {history?.total ?? 0} total
                  </span>
                </div>
                <div className="max-h-64 divide-y divide-[#F3DCE7] overflow-y-auto">
                  {recentIncidents.length === 0 ? (
                    <p className="p-4 text-xs text-[#817681]">
                      No recorded incidents in the operational queue yet.
                    </p>
                  ) : (
                    recentIncidents.map((inc) => (
                      <button
                        key={inc.incident_id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false)
                          onNavigate('history')
                        }}
                        className="block w-full px-4 py-2.5 text-left transition hover:bg-[#FFF5F9]"
                      >
                        <p className="font-mono text-[11px] font-semibold text-[#D95791]">
                          {inc.incident_id}
                        </p>
                        <p className="truncate text-xs font-medium text-[#29232B]">
                          {inc.title}
                        </p>
                        <p className="text-[11px] capitalize text-[#817681]">
                          {inc.severity} · {inc.status}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            disabled={refreshing}
            className="h-9 px-3"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden md:inline">Sync Live State</span>
          </Button>

          {/* SOC Analyst Profile Pill */}
          <div className="hidden items-center gap-2.5 rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] py-1 pr-3 pl-1.5 md:flex">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FCE7F1] text-[#D95791]">
              <UserCheck className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <p className="text-xs font-semibold text-[#29232B]">SOC Analyst</p>
              <p className="flex items-center gap-1 text-[10px] text-[#817681]">
                <ShieldCheck className="h-3 w-3 text-[#22A06B]" />
                Human-in-Loop
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
