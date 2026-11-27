import { X } from 'lucide-react'
import { Dialog as RadixDialog } from 'radix-ui'
import type { ReactNode } from 'react'

type DialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  /** Save and Cancel, or Close, at the bottom. */
  footer?: ReactNode
  width?: number
}

/**
 * A dialog over the page (spec 4.7). Escape or Cancel closes it without saving.
 * Its content mounts each time it opens, so a form inside starts afresh.
 */
export function Dialog({ open, onOpenChange, title, description, children, footer, width = 500 }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-ink/45" />
        <RadixDialog.Content
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-48px)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-panel bg-panel shadow-lift focus:outline-none"
          style={{ width }}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <div className="flex items-start justify-between gap-4 px-6 pt-5">
            <div>
              <RadixDialog.Title className="m-0 text-[18px] font-semibold">{title}</RadixDialog.Title>
              {description && (
                <RadixDialog.Description className="m-0 mt-1 text-[13px] text-ink-muted">
                  {description}
                </RadixDialog.Description>
              )}
            </div>
            <RadixDialog.Close
              className="-mr-2 grid size-8 place-items-center rounded-control text-ink-muted hover:bg-soft hover:text-ink"
              aria-label="Close"
            >
              <X size={18} aria-hidden="true" />
            </RadixDialog.Close>
          </div>
          <div className="min-h-0 overflow-y-auto px-6 pt-4 pb-2">{children}</div>
          {footer && <div className="flex justify-end gap-2 px-6 pt-3 pb-5">{footer}</div>}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
