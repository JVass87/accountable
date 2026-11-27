import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'

/** Something inside the dialog that remembers how often it was clicked. */
function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>
}

function Page() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <Dialog open={open} onOpenChange={setOpen} title="Counting">
        <Counter />
      </Dialog>
    </>
  )
}

describe('Dialog', () => {
  it('is named by its title and described by its description, with its footer', () => {
    render(
      <Dialog
        open
        onOpenChange={vi.fn()}
        title="Log activity"
        description="On Dana Whitfield"
        footer={<button>Save</button>}
      >
        <p>The form</p>
      </Dialog>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Log activity' })
    expect(dialog).toHaveAccessibleDescription('On Dana Whitfield')
    expect(screen.getByText('The form')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('has no description when it is given none', () => {
    render(
      <Dialog open onOpenChange={vi.fn()} title="Delete this activity?">
        <p>This can't be undone.</p>
      </Dialog>,
    )
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('')
  })

  it('closes with its Close button or Escape', async () => {
    const onOpenChange = vi.fn()
    render(
      <Dialog open onOpenChange={onOpenChange} title="Add deal">
        <p>The form</p>
      </Dialog>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange.mock.calls).toEqual([[false], [false]])
  })

  it('starts its content afresh each time it opens', async () => {
    render(<Page />)
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))
    await userEvent.click(screen.getByRole('button', { name: 'Clicked 0 times' }))
    expect(screen.getByRole('button', { name: 'Clicked 1 times' })).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Open' }))

    expect(screen.getByRole('button', { name: 'Clicked 0 times' })).toBeInTheDocument()
  })
})
