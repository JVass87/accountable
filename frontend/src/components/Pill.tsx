import type { StageKey, StatusKey } from '../api/types'
import { stage, statusOf } from '../lib/stages'

/** A tint with a solid dot and ink text, readable at 12px: light in light mode, dark in dark mode (spec 4.6). */
function TintPill({
  tint,
  dot,
  children,
  className = '',
}: {
  tint: string
  dot?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex h-[22px] items-center gap-1.5 rounded-full px-2 text-[12px] font-medium whitespace-nowrap text-ink ${className}`}
      style={{ backgroundColor: tint }}
    >
      {dot && <span className="size-[7px] shrink-0 rounded-full" style={{ backgroundColor: dot }} aria-hidden="true" />}
      {children}
    </span>
  )
}

export function StagePill({ stage: key }: { stage: StageKey }) {
  const s = stage(key)
  return (
    <TintPill tint={s.tint} dot={s.color}>
      {s.name}
    </TintPill>
  )
}

export function StatusPill({ status }: { status: StatusKey }) {
  const s = statusOf(status)
  return (
    <TintPill tint={s.tint} dot={s.color}>
      {s.name}
    </TintPill>
  )
}

/** "Late", for an open deal past its close date. */
export function LatePill() {
  return (
    <span className="inline-flex h-[18px] items-center rounded-full bg-tint-alert px-1.5 text-[10px] font-semibold text-alert-text">
      Late
    </span>
  )
}

/** A probability in a pill tinted with the stage's color, as on pipeline cards. */
export function ProbabilityPill({ stage: key, probability }: { stage: StageKey; probability: number }) {
  return (
    <span
      className="mono rounded-full px-1.5 py-px text-[10px] font-semibold text-ink"
      style={{ backgroundColor: stage(key).tint }}
    >
      {probability}%
    </span>
  )
}

/** A small count, as in a panel heading: "4 overdue". */
export function CountPill({ children, tone = 'default' }: { children: React.ReactNode; tone?: 'default' | 'alert' }) {
  const color = tone === 'alert' ? 'bg-tint-alert text-alert-text' : 'bg-tint-mist text-ink'
  return <span className={`mono rounded-full px-[7px] py-px text-[11px] font-semibold ${color}`}>{children}</span>
}
