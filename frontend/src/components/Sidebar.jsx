import { ChevronLeft, ChevronRight, ShieldAlert, X } from 'lucide-react'
import { NAV_ITEMS } from '../constants/navigation'

export default function Sidebar({
  activePage,
  onNavigate,
  health,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) {
  const hindsightOk = health?.hindsight?.healthy
  const groqOk = health?.groq?.healthy

  function handleSelect(id) {
    onNavigate(id)
    if (mobileOpen && onCloseMobile) {
      onCloseMobile()
    }
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#29232B]/30 backdrop-blur-[2px] lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[#F3DCE7] bg-white shadow-sm transition-all duration-200 lg:static lg:z-auto ${collapsed ? 'w-20' : 'w-72'
          } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header */}
        <div
          className={`flex items-center border-b border-[#F3DCE7] py-5 ${collapsed ? 'justify-center px-3' : 'justify-between px-5'
            }`}
        >
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F3DCE7] bg-gradient-to-br from-[#FCE7F1] to-[#FFF5F9] shadow-xs">
              <ShieldAlert className="h-5 w-5 text-[#D95791]" strokeWidth={2.1} />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-[#29232B]">
                  AEGISOPS AI
                </p>
                <p className="truncate text-[11px] font-medium text-[#D95791]">
                  Hindsight SOC Platform
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[#817681] hover:bg-[#FCE7F1] hover:text-[#D95791] lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>

          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden rounded-lg border border-[#F3DCE7] bg-[#FFFAFC] p-1.5 text-[#817681] transition hover:bg-[#FCE7F1] hover:text-[#D95791] lg:inline-flex"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="hidden justify-center border-b border-[#F3DCE7] py-2 lg:flex">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="rounded-lg border border-[#F3DCE7] bg-[#FFFAFC] p-1.5 text-[#817681] transition hover:bg-[#FCE7F1] hover:text-[#D95791]"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {!collapsed && (
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-[#817681]">
              SOC Workspace
            </p>
          )}
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activePage === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`group relative flex w-full cursor-pointer items-center rounded-xl py-2.5 text-left text-sm font-medium transition-all duration-150 ${collapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
                  } ${active
                    ? 'bg-[#FCE7F1] font-semibold text-[#D95791]'
                    : 'text-[#817681] hover:bg-[#FFF5F9] hover:text-[#29232B]'
                  }`}
              >
                {active && (
                  <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-[#E879A8]" />
                )}
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition-colors ${active
                    ? 'text-[#D95791]'
                    : 'text-[#817681] group-hover:text-[#D95791]'
                    }`}
                  strokeWidth={active ? 2.2 : 1.85}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            )
          })}
        </nav>

        {/* Live Dependency Card */}
        <div className="border-t border-[#F3DCE7] p-3.5">
          {collapsed ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] py-2.5">
              <span
                title={`Hindsight: ${hindsightOk ? 'Connected' : 'Degraded'}`}
                className={`h-2.5 w-2.5 rounded-full ${hindsightOk ? 'bg-[#22A06B]' : 'bg-[#E6A23C]'
                  }`}
              />
              <span
                title={`Groq: ${groqOk ? 'Ready' : 'Unconfigured'}`}
                className={`h-2.5 w-2.5 rounded-full ${groqOk ? 'bg-[#E879A8]' : 'bg-[#E6A23C]'
                  }`}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-[#F3DCE7] bg-[#FFF5F9] p-3.5 text-xs">
              <div className="mb-2.5 flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#817681]">
                  Live Dependencies
                </p>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#D95791] ring-1 ring-[#F3DCE7]">
                  Real-Time
                </span>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#29232B]">Hindsight Memory</span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${hindsightOk ? 'text-[#22A06B]' : 'text-[#b97718]'
                      }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${hindsightOk ? 'bg-[#22A06B]' : 'bg-[#E6A23C]'
                        }`}
                    />
                    {health ? (hindsightOk ? 'Connected' : 'Degraded') : 'Checking'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#29232B]">Groq Reasoning</span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${groqOk ? 'text-[#D95791]' : 'text-[#b97718]'
                      }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${groqOk ? 'bg-[#E879A8]' : 'bg-[#E6A23C]'
                        }`}
                    />
                    {health ? (groqOk ? 'Ready' : 'Unconfigured') : 'Checking'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
