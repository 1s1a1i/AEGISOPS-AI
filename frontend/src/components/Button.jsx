import { Loader2 } from 'lucide-react'

const VARIANTS = {
  primary:
    'bg-[#E879A8] text-white border border-[#E879A8] shadow-sm hover:bg-[#D95791] hover:border-[#D95791] active:scale-[0.99]',
  secondary:
    'bg-white text-[#D95791] border border-[#E879A8] hover:bg-[#FFF5F9] hover:border-[#D95791] active:scale-[0.99]',
  neutral:
    'bg-white text-[#29232B] border border-[#F3DCE7] hover:bg-[#FFF5F9] hover:border-[#e6bfd2] active:scale-[0.99]',
  soft:
    'bg-[#FCE7F1] text-[#D95791] border border-[#F3DCE7] hover:bg-[#f9d7e8] active:scale-[0.99]',
  danger:
    'bg-[#E05270] text-white border border-[#E05270] shadow-sm hover:bg-[#c93e5b] hover:border-[#c93e5b] active:scale-[0.99]',
  warning:
    'bg-[#E6A23C] text-white border border-[#E6A23C] shadow-sm hover:bg-[#cf8e2a] hover:border-[#cf8e2a] active:scale-[0.99]',
  ghost:
    'bg-transparent text-[#817681] border border-transparent hover:bg-[#FCE7F1]/70 hover:text-[#29232B]',
}

const SIZES = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-11 px-5 text-sm rounded-xl gap-2',
  icon: 'h-9 w-9 p-0 rounded-xl justify-center',
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  const variantCls = VARIANTS[variant] || VARIANTS.primary
  const sizeCls = SIZES[size] || SIZES.md

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E879A8]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFAFC] disabled:cursor-not-allowed disabled:opacity-55 ${variantCls} ${sizeCls} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  )
}
