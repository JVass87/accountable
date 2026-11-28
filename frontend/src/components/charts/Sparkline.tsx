import { Line, LineChart, YAxis } from 'recharts'

/** A small Sea Green line of the last 12 months, beside the band's first figure. */
export function Sparkline({ values, width = 150, height = 40 }: { values: number[]; width?: number; height?: number }) {
  const data = values.map((value, index) => ({ index, value }))
  const last = data.length - 1
  return (
    <div aria-hidden="true">
      <LineChart width={width} height={height} data={data} margin={{ top: 5, right: 5, bottom: 5, left: 2 }}>
        <YAxis hide domain={[0, 'dataMax']} />
        <Line
          type="monotone"
          dataKey="value"
          stroke="var(--color-primary)"
          strokeWidth={2}
          isAnimationActive={false}
          dot={(props: { cx?: number; cy?: number; index?: number }) =>
            props.index === last ? (
              <circle key="last" cx={props.cx} cy={props.cy} r={3.5} fill="var(--color-primary)" />
            ) : (
              <g key={`dot-${props.index}`} />
            )
          }
        />
      </LineChart>
    </div>
  )
}
