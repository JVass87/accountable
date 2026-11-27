import type { ReactNode } from 'react'

/** The look of every chart's tooltip: a small white card with a soft shadow. */
export function ChartTooltip({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-control bg-panel px-3 py-2 text-[12px] shadow-lift ring-1 ring-hair">
      <div className="font-semibold text-ink">{title}</div>
      <div className="mt-0.5 text-ink-muted">{children}</div>
    </div>
  )
}

export const AXIS_TICK = { fontFamily: 'JetBrains Mono, ui-monospace, monospace', fontSize: 11, fill: '#456C79' }
export const GRID = '#E8EEF0'
