import type { ReactNode } from 'react'

interface MetricCardProps {
  label: string
  value: ReactNode
  sublabel?: ReactNode | undefined
  icon?: ReactNode | undefined
  live?: boolean | undefined
  stale?: boolean | undefined
}

export function MetricCard({ label, value, sublabel, icon, live, stale }: MetricCardProps) {
  return (
    <div
      className={`rounded-2xl border p-5 ${
        stale
          ? 'border-[var(--status-warning)] bg-[var(--bg-surface)] opacity-80'
          : 'border-[var(--border-default)] bg-[var(--bg-surface)]'
      }`}
      data-stale={stale ? 'true' : undefined}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wider">
          {label}
        </span>
        <div className="flex items-center gap-2">
          {icon}
          {stale && (
            <span
              className="rounded-full bg-[var(--status-warning)]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--status-warning)]"
              role="status"
              title="Displayed values may be out of date"
            >
              Stale
            </span>
          )}
          {live && !stale && (
            <span
              className="h-2 w-2 rounded-full bg-[var(--status-success)] animate-pulse motion-reduce:animate-none"
              aria-hidden="true"
            />
          )}
        </div>
      </div>
      <div className="number-xl text-[var(--text-primary)]">{value}</div>
      {sublabel && (
        <div className="mt-1 text-xs text-[var(--text-muted)]">{sublabel}</div>
      )}
    </div>
  )
}