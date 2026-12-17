import { X } from 'lucide-react'
import { useEffect } from 'react'

export default function Modal({ open, onClose, title, subtitle, children, footer }) {
  useEffect(() => {
    if (!open) return
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#29232B]/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="animate-modal-enter flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#F3DCE7] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#F3DCE7] bg-[#FFF5F9] px-6 py-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#29232B]">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#817681]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#817681] transition hover:bg-[#FCE7F1] hover:text-[#D95791]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#F3DCE7] bg-[#FFFAFC] px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
