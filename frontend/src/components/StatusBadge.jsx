export function SeverityBadge({ severity }) {
  const styles = {
    critical: 'border-[#f4b9c5] bg-[#fdecef] text-[#E05270]',
    high: 'border-[#f4d8ad] bg-[#fef6e8] text-[#b97718]',
    medium: 'border-[#F3DCE7] bg-[#FCE7F1] text-[#D95791]',
    low: 'border-[#d6e4e0] bg-[#edf7f2] text-[#22A06B]',
  }
  const key = String(severity || 'medium').toLowerCase()
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        styles[key] || styles.medium
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          key === 'critical'
            ? 'bg-[#E05270]'
            : key === 'high'
            ? 'bg-[#E6A23C]'
            : key === 'low'
            ? 'bg-[#22A06B]'
            : 'bg-[#E879A8]'
        }`}
      />
      {key}
    </span>
  )
}

export function StatusBadge({ status }) {
  const styles = {
    open: 'border-[#f4b9c5] bg-[#fdecef] text-[#E05270]',
    investigating: 'border-[#f4d8ad] bg-[#fef6e8] text-[#b97718]',
    contained: 'border-[#F3DCE7] bg-[#FCE7F1] text-[#D95791]',
    resolved: 'border-[#bde6d3] bg-[#eaf8f1] text-[#22A06B]',
    closed: 'border-[#e7dfe4] bg-[#f7f4f6] text-[#817681]',
  }
  const key = String(status || 'investigating').toLowerCase()
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
        styles[key] || styles.investigating
      }`}
    >
      {key}
    </span>
  )
}

export function VerificationBadge({ verified }) {
  return verified ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#bde6d3] bg-[#eaf8f1] px-2.5 py-0.5 text-xs font-medium text-[#22A06B]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#22A06B]" />
      Analyst Verified
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f4d8ad] bg-[#fef6e8] px-2.5 py-0.5 text-xs font-medium text-[#b97718]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#E6A23C]" />
      Unconfirmed AI Hypothesis
    </span>
  )
}
