import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'

const VARIANTS = {
  error: {
    container: 'border-[#f4b9c5] bg-[#fff2f5] text-[#29232B]',
    accent: 'bg-[#E05270]',
    icon: XCircle,
    iconColor: 'text-[#E05270]',
  },
  success: {
    container: 'border-[#bde6d3] bg-[#f1fbf6] text-[#29232B]',
    accent: 'bg-[#22A06B]',
    icon: CheckCircle2,
    iconColor: 'text-[#22A06B]',
  },
  warning: {
    container: 'border-[#f4d8ad] bg-[#fff9ef] text-[#29232B]',
    accent: 'bg-[#E6A23C]',
    icon: AlertTriangle,
    iconColor: 'text-[#E6A23C]',
  },
  info: {
    container: 'border-[#F3DCE7] bg-[#FFF5F9] text-[#29232B]',
    accent: 'bg-[#E879A8]',
    icon: Info,
    iconColor: 'text-[#D95791]',
  },
}

export default function AlertBanner({ variant = 'info', title, message, onDismiss }) {
  if (!message) return null
  const cfg = VARIANTS[variant] || VARIANTS.info
  const Icon = cfg.icon

  return (
    <div
      role="alert"
      className={`animate-page-enter relative flex items-start justify-between gap-3 overflow-hidden rounded-2xl border px-4 py-3.5 text-sm shadow-sm ${cfg.container}`}
    >
      <span className={`absolute inset-y-0 left-0 w-1 ${cfg.accent}`} />
      <div className="flex items-start gap-3 pl-1.5">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconColor}`} />
        <div>
          {title && <p className="font-semibold text-[#29232B]">{title}</p>}
          <p className="text-xs leading-relaxed text-[#5c535d]">{message}</p>
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1 text-[#817681] transition hover:bg-[#FCE7F1] hover:text-[#D95791]"
          aria-label="Dismiss notification"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
