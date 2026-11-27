import { type HTMLAttributes, type ReactNode, useId } from 'react'

type PanelProps = HTMLAttributes<HTMLElement> & {
  title?: ReactNode
  subtitle?: ReactNode
  /** Shown on the right of the panel's heading. */
  aside?: ReactNode
  as?: 'section' | 'div'
}

/** A white, rounded panel with no outline (spec 4.6). */
export function Panel({ title, subtitle, aside, as: Tag = 'section', className = '', children, ...rest }: PanelProps) {
  const titleId = useId()
  return (
    <Tag
      className={`rounded-panel bg-panel px-[22px] py-5 shadow-panel ${className}`}
      aria-labelledby={title ? titleId : undefined}
      {...rest}
    >
      {(title || aside) && (
        <div className="mb-3.5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            {title && (
              <h2 id={titleId} className="m-0 text-[16px] font-semibold">
                {title}
              </h2>
            )}
            {subtitle && <p className="m-0 mt-0.5 text-[12px] text-ink-muted">{subtitle}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
    </Tag>
  )
}

/** A record's details as label and value pairs. */
export function DetailList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="m-0 grid grid-cols-[120px_1fr] gap-x-4 gap-y-2.5 text-[14px]">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-[12px] font-medium text-ink-muted">{item.label}</dt>
          <dd className="m-0 min-w-0 break-words">{item.value ?? <span className="text-ink-muted">–</span>}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A compact list of linked records, without search or sorting (spec 3.8). */
export function CompactList({ children, empty }: { children: ReactNode[]; empty: string }) {
  if (children.length === 0) return <p className="m-0 text-[13px] text-ink-muted">{empty}</p>
  return <ul className="m-0 list-none p-0">{children}</ul>
}

export function CompactRow({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-hair py-2.5 last:border-b-0">
      <div className="min-w-0">{children}</div>
      {aside && <div className="flex shrink-0 items-center gap-2">{aside}</div>}
    </li>
  )
}
