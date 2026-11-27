import { CartesianGrid, LabelList, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { monthName, usd, usdShort } from '../../lib/format'
import { AXIS_TICK, ChartTooltip, GRID } from './ChartTooltip'

type Point = { label: string; full: string; value: number }

/** Round steps for the money axis: 0, $50k, $100k, $150k rather than $35k, $70k... */
export function moneyTicks(max: number): number[] {
  const steps = [1_000, 2_000, 2_500, 5_000, 10_000, 20_000, 25_000, 50_000, 100_000, 200_000, 250_000, 500_000, 1_000_000, 2_000_000, 2_500_000, 5_000_000]
  const step = steps.find((s) => max / s <= 4) ?? Math.ceil(max / 4)
  const top = Math.max(step, Math.ceil(max / step) * step)
  return Array.from({ length: top / step + 1 }, (_, i) => i * step)
}

/**
 * Revenue won by month: a Midnight line with a marker for each month, and this month
 * picked out in Sea Green on a light Sea Green column, labelled with its value (spec 4.7).
 */
export function RevenueLine({ months }: { months: { month: string; value: number }[] }) {
  const data: Point[] = months.map((m) => ({ label: monthName(m.month), full: monthName(m.month, 'long'), value: m.value }))
  const last = data.length - 1
  const thisMonth = data[last]
  const ticks = moneyTicks(Math.max(...data.map((d) => d.value), 0))

  return (
    <div role="img" aria-label={`Revenue won by month. ${data.map((d) => `${d.full}: ${usd(d.value)}`).join('; ')}.`}>
      <ResponsiveContainer width="100%" height={300} initialDimension={{ width: 640, height: 300 }}>
        <LineChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          {thisMonth && <ReferenceArea x1={thisMonth.label} x2={thisMonth.label} fill="#06D6A0" fillOpacity={0.1} radius={6} ifOverflow="visible" />}
          <XAxis dataKey="label" scale="band" axisLine={false} tickLine={false} tick={AXIS_TICK} interval={0} />
          <YAxis
            tickFormatter={usdShort}
            axisLine={false}
            tickLine={false}
            tick={AXIS_TICK}
            width={52}
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1]!]}
          />
          <Tooltip
            cursor={{ stroke: '#CDD8DB', strokeWidth: 1 }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined
              if (!active || !point) return null
              return <ChartTooltip title={point.full}>{usd(point.value)} won</ChartTooltip>
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="#073B4C"
            strokeWidth={2}
            isAnimationActive={false}
            dot={(props: { cx?: number; cy?: number; index?: number }) => {
              const current = props.index === last
              return (
                <circle
                  key={`dot-${props.index}`}
                  cx={props.cx}
                  cy={props.cy}
                  r={current ? 6 : 4}
                  fill={current ? '#06D6A0' : '#FFFFFF'}
                  stroke="#073B4C"
                  strokeWidth={2}
                />
              )
            }}
            activeDot={{ r: 6, fill: '#073B4C', stroke: '#FFFFFF', strokeWidth: 2 }}
          >
            <LabelList
              dataKey="value"
              content={(props) => {
                if (props.index !== last) return null
                const x = Number(props.x ?? 0)
                const y = Number(props.y ?? 0)
                return (
                  <text x={x - 12} y={y + 4} textAnchor="end" style={{ font: '600 12px "JetBrains Mono", monospace', fill: '#073B4C' }}>
                    {usd(Number(props.value ?? 0))}
                  </text>
                )
              }}
            />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
