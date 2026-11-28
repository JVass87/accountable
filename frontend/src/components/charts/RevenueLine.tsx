import {
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { monthName, usd, usdShort } from '../../lib/format'
import { AXIS_TICK, ChartTooltip, GRID } from './ChartTooltip'

type Point = { label: string; full: string; value: number }

// The geometry of mockup 3's chart: 300px tall with 5px under it, a 50px money axis,
// months along the bottom from the first point to the last.
const HEIGHT = 305
const MARGIN = { top: 12, right: 12, bottom: 5, left: 0 }

/** Round steps for the money axis: 0, $50k, $100k, $150k rather than $35k, $70k... */
export function moneyTicks(max: number): number[] {
  const steps = [
    1_000, 2_000, 2_500, 5_000, 10_000, 20_000, 25_000, 50_000, 100_000, 200_000, 250_000, 500_000, 1_000_000,
    2_000_000, 2_500_000, 5_000_000,
  ]
  const step = steps.find((s) => max / s <= 4) ?? Math.ceil(max / 4)
  const top = Math.max(step, Math.ceil(max / step) * step)
  return Array.from({ length: top / step + 1 }, (_, i) => i * step)
}

type AreaProps = { x?: number; y?: number; width?: number; height?: number }

/** This month's light Sea Green column: from halfway back to last month, to the chart's right edge. */
function ThisMonthColumn({ x = 0, y = 0, width = 0, height = 0 }: AreaProps) {
  return (
    <rect
      x={x + width / 2}
      y={y}
      width={width / 2 + MARGIN.right}
      height={height}
      rx={6}
      fill="var(--color-primary)"
      fillOpacity={0.1}
    />
  )
}

type TickProps = { x?: number; y?: number; index?: number; payload?: { value: string }; last: number }

/** A month under the chart; the last one ends at its point, so it stays inside the chart. */
function MonthTick({ x = 0, y = 0, index, payload, last }: TickProps) {
  return (
    <text x={x} y={y} dy="0.71em" textAnchor={index === last ? 'end' : 'middle'} {...AXIS_TICK}>
      {payload?.value}
    </text>
  )
}

/**
 * Revenue won by month: an ink line (Midnight, or Sea Mist in dark mode) with a marker for each month, and this month
 * picked out in Sea Green on a light Sea Green column, labelled with its value (spec 4.7).
 */
export function RevenueLine({ months }: { months: { month: string; value: number }[] }) {
  const data: Point[] = months.map((m) => ({
    label: monthName(m.month),
    full: monthName(m.month, 'long'),
    value: m.value,
  }))
  const last = data.length - 1
  const thisMonth = data[last]
  const previous = data[last - 1]
  const ticks = moneyTicks(Math.max(...data.map((d) => d.value), 0))

  return (
    <div role="img" aria-label={`Revenue won by month. ${data.map((d) => `${d.full}: ${usd(d.value)}`).join('; ')}.`}>
      <ResponsiveContainer width="100%" height={HEIGHT} initialDimension={{ width: 640, height: HEIGHT }}>
        <LineChart data={data} margin={MARGIN}>
          <CartesianGrid vertical={false} stroke={GRID} />
          {thisMonth && previous && (
            <ReferenceArea
              x1={previous.label}
              x2={thisMonth.label}
              ifOverflow="visible"
              shape={(props: AreaProps) => <ThisMonthColumn {...props} />}
            />
          )}
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={<MonthTick last={last} />}
            tickMargin={8}
            height={26}
            interval={0}
          />
          <YAxis
            tickFormatter={usdShort}
            axisLine={false}
            tickLine={false}
            tick={AXIS_TICK}
            tickMargin={4}
            width={50}
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1]!]}
          />
          <Tooltip
            cursor={{ stroke: 'var(--color-chart-cursor)', strokeWidth: 1 }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined
              if (!active || !point) return null
              return <ChartTooltip title={point.full}>{usd(point.value)} won</ChartTooltip>
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--color-ink)"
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
                  fill={current ? 'var(--color-primary)' : 'var(--color-panel)'}
                  stroke="var(--color-ink)"
                  strokeWidth={2}
                />
              )
            }}
            activeDot={{ r: 6, fill: 'var(--color-ink)', stroke: 'var(--color-panel)', strokeWidth: 2 }}
          >
            <LabelList
              dataKey="value"
              content={(props) => {
                if (props.index !== last) return null
                const x = Number(props.x ?? 0)
                const y = Number(props.y ?? 0)
                return (
                  <text
                    x={x - 12}
                    y={y + 4}
                    textAnchor="end"
                    style={{ font: '600 12px "JetBrains Mono", monospace', fill: 'var(--color-ink)' }}
                  >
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
