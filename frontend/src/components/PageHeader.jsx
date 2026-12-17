export default function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F3DCE7] pb-5">
      <div className="min-w-0">
        {eyebrow && (
          <span className="inline-flex items-center rounded-full border border-[#F3DCE7] bg-[#FCE7F1] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#D95791]">
            {eyebrow}
          </span>
        )}
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#29232B]">
          {title}
        </h2>
        {description && (
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#817681]">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  )
}
