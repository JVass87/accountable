import { Bar, BarChart, CartesianGrid, Rectangle, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { monthName } from '../../lib/format'
import { AXIS_TICK, ChartTooltip, GRID } from './ChartTooltip'

type Point = { label: string; full: string; won: number; lost: number }

type ShapeProps = { x?: number; y?: number; width?: number; height?: number; payload?: Point; fill?: string }

/** Deals won and lost each month: stacked, Won in Sea Green under Lost (Midnight, or Sea Mist in dark mode), 2px apart (spec 4.7). */
export function WonLostBars({ months }: { months: { month: string; won: number; lost: number }[] }) {
  const data: Point[] = months.map((m) => ({
    label: monthName(m.month, 'initial'),
    full: monthName(m.month, 'long'),
    won: m.won,
    lost: m.lost,
  }))

  return (
    <div
      role="img"
      aria-label={`Deals won and lost by month. ${data.map((d) => `${d.full}: ${d.won} won, ${d.lost} lost`).join('; ')}.`}
    >
      <ResponsiveContainer width="100%" height={330} initialDimension={{ width: 360, height: 330 }}>
        <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={AXIS_TICK}
            tickMargin={8}
            height={26}
            interval={0}
          />
          <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={AXIS_TICK} width={20} />
          <Tooltip
            cursor={{ fill: 'var(--color-soft)' }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined
              if (!active || !point) return null
              return (
                <ChartTooltip title={point.full}>
                  {point.won} won, {point.lost} lost
                </ChartTooltip>
              )
            }}
          />
          <Bar
            dataKey="won"
            stackId="closed"
            fill="var(--color-primary)"
            barSize={14}
            isAnimationActive={false}
            shape={(props: ShapeProps) => <Rectangle {...props} radius={props.payload?.lost ? 0 : [4, 4, 0, 0]} />}
          />
          <Bar
            dataKey="lost"
            stackId="closed"
            fill="var(--color-stage-lost)"
            barSize={14}
            isAnimationActive={false}
            shape={(props: ShapeProps) => {
              // A 2px gap above the won bar.
              const gap = props.payload?.won && props.height ? 2 : 0
              return <Rectangle {...props} height={Math.max(0, (props.height ?? 0) - gap)} radius={[4, 4, 0, 0]} />
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
