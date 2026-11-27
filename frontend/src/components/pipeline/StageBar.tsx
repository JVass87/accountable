import type { BoardFigures } from '../../lib/pipeline'
import { stage as stageOf } from '../../lib/stages'
import { percent, usd } from '../../lib/format'

/** The open pipeline's value split by stage, with each stage's name and share (spec 3.9). */
export function StageBar({ figures }: { figures: BoardFigures }) {
  const parts = figures.byStage.filter((s) => s.total > 0)
  if (parts.length === 0) return <div className="pt-[18px]" />
  return (
    <div
      className="pt-[18px]"
      role="img"
      aria-label={`Open pipeline by stage: ${parts.map((p) => `${stageOf(p.stage).name} ${percent(p.share)}`).join(', ')}`}
    >
      <div className="flex h-3 gap-0.5">
        {parts.map((p, i) => (
          <span
            key={p.stage}
            title={`${stageOf(p.stage).name}: ${usd(p.total)}`}
            className={`block h-full ${i === 0 ? 'rounded-l-md' : ''} ${i === parts.length - 1 ? 'rounded-r-md' : ''}`}
            style={{ width: `${p.share * 100}%`, backgroundColor: stageOf(p.stage).color }}
          />
        ))}
      </div>
      <div className="mt-2 flex gap-0.5 text-[12px] text-ink-on-dark-dim" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.stage} className="overflow-hidden whitespace-nowrap" style={{ width: `${p.share * 100}%` }}>
            {stageOf(p.stage).name}
            <b className="mono ml-1.5 font-medium text-ink-on-dark">{percent(p.share)}</b>
          </span>
        ))}
      </div>
    </div>
  )
}
