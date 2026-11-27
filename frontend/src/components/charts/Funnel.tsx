import { Funnel as RechartsFunnel, FunnelChart, Tooltip } from 'recharts'
import type { FunnelStep } from '../../api/types'
import { percent, usd } from '../../lib/format'
import { stage } from '../../lib/stages'
import { ChartTooltip } from './ChartTooltip'

const WIDTH = 220
const ROW = 50

type Point = { name: string; value: number; deals: number; fill: string }

/**
 * The sales funnel: a tapered shape in the stage colors, with each stage's value,
 * number of deals and share of the value before listed beside it (spec 4.7).
 */
export function Funnel({ steps }: { steps: FunnelStep[] }) {
  const data: Point[] = steps.map((s) => ({ name: stage(s.stage).name, value: s.value, deals: s.deals, fill: stage(s.stage).color }))

  return (
    <div className="grid grid-cols-[220px_1fr] items-center gap-[18px]">
      <div role="img" aria-label={`Sales funnel. ${steps.map((s) => `${stage(s.stage).name}: ${usd(s.value)}`).join('; ')}.`}>
        <FunnelChart width={WIDTH} height={ROW * data.length} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          <Tooltip
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined
              if (!active || !point) return null
              return (
                <ChartTooltip title={point.name}>
                  {usd(point.value)} from {point.deals} {point.deals === 1 ? 'deal' : 'deals'}
                </ChartTooltip>
              )
            }}
          />
          <RechartsFunnel dataKey="value" data={data} isAnimationActive={false} lastShapeType="rectangle" stroke="#FFFFFF" strokeWidth={3} />
        </FunnelChart>
      </div>
      <ol className="m-0 list-none p-0" aria-label="Value that reached each stage">
        {steps.map((s) => (
          <li key={s.stage} className="flex h-[50px] flex-col justify-center border-b border-hair last:border-b-0">
            <div className="flex justify-between text-[13px] font-semibold">
              <span>{stage(s.stage).name}</span>
              <span className="mono font-medium">{usd(s.value)}</span>
            </div>
            <small className="text-[12px] text-ink-muted">
              {s.deals} {s.deals === 1 ? 'deal' : 'deals'}
              {s.share !== null && ` · ${percent(s.share)} of the value before`}
            </small>
          </li>
        ))}
      </ol>
    </div>
  )
}
