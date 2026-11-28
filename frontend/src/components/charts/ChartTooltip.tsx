import type { ReactNode } from 'react'

/** The look of every chart's tooltip: a small card that floats over the chart (`raised`). */
export function ChartTooltip({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-control bg-raised px-3 py-2 text-[12px] shadow-lift ring-1 ring-hair">
      <div className="font-semibold text-ink">{title}</div>
      <div className="mt-0.5 text-ink-muted">{children}</div>
    </div>
  )
}

export const AXIS_TICK = {
  fontFamily: 'JetBrains Mono, ui-monospace, monospace',
  fontSize: 11,
  fill: 'var(--color-ink-muted)',
}
export const GRID = 'var(--color-chart-grid)'
