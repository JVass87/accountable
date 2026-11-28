import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'onDark'

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-ink-on-bright hover:brightness-95',
  secondary: 'bg-panel text-ink ring-1 ring-field ring-inset hover:bg-soft',
  danger: 'bg-alert-strong text-white hover:brightness-95',
  ghost: 'bg-transparent text-ink hover:bg-soft',
  /** On the Midnight band. */
  onDark: 'bg-white/10 text-ink-on-dark hover:bg-white/15 hover:text-white',
}

const sizes = {
  md: 'h-[38px] px-[15px] text-[14px]',
  sm: 'h-8 px-3 text-[13px]',
  /** As tall as `md`, for a button with only an icon. */
  square: 'size-[38px]',
}

export function buttonClass(variant: Variant = 'secondary', size: keyof typeof sizes = 'md'): string {
  const sizing = sizes[size]
  return `inline-flex items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition disabled:opacity-60 ${sizing} ${variants[variant]}`
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: 'md' | 'sm'
  icon?: ReactNode
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest}>
      {icon}
      {children}
    </button>
  )
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  tone?: 'default' | 'danger'
}

/** A small square button with only an icon, and an accessible name. */
export function IconButton({
  label,
  tone = 'default',
  className = '',
  children,
  type = 'button',
  ...rest
}: IconButtonProps) {
  const color =
    tone === 'danger'
      ? 'text-ink-muted hover:text-alert-text hover:bg-tint-alert'
      : 'text-ink-muted hover:text-ink hover:bg-soft'
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-grid size-8 place-items-center rounded-control transition ${color} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
