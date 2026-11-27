import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMoreBelow } from './useMoreBelow'

/** A list that scrolls, saying "More below" while the hook says there's more. */
function Feed({ items }: { items: string[] }) {
  const [ref, more] = useMoreBelow<HTMLUListElement>()
  return (
    <>
      <ul ref={ref} aria-label="Feed">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      {more && <p>More below</p>}
    </>
  )
}

// jsdom lays nothing out, so the list's sizes and scroll position are set here.
const size = { contentHeight: 0, shownHeight: 0, scrolled: 0 }

beforeEach(() => {
  Object.assign(size, { contentHeight: 600, shownHeight: 300, scrolled: 0 })
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => size.contentHeight)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.shownHeight)
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(() => size.scrolled)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const moreBelow = () => screen.queryByText('More below')

describe('useMoreBelow', () => {
  it('says there’s more below while the content is taller than what shows', () => {
    render(<Feed items={['Call Priya', 'Email Dana']} />)
    expect(moreBelow()).toBeInTheDocument()
  })

  it('says nothing when everything shows', () => {
    size.contentHeight = 300
    render(<Feed items={['Call Priya']} />)
    expect(moreBelow()).not.toBeInTheDocument()
  })

  it('stops once the list is scrolled to its foot, and starts again when scrolled back', () => {
    render(<Feed items={['Call Priya', 'Email Dana']} />)
    size.scrolled = 300
    fireEvent.scroll(screen.getByRole('list', { name: 'Feed' }))
    expect(moreBelow()).not.toBeInTheDocument()
    size.scrolled = 100
    fireEvent.scroll(screen.getByRole('list', { name: 'Feed' }))
    expect(moreBelow()).toBeInTheDocument()
  })

  it('notices when rows are added', async () => {
    size.contentHeight = 300
    const { rerender } = render(<Feed items={['Call Priya']} />)
    expect(moreBelow()).not.toBeInTheDocument()
    size.contentHeight = 600
    rerender(<Feed items={['Call Priya', 'Email Dana']} />)
    expect(await screen.findByText('More below')).toBeInTheDocument()
  })

  it('notices when the list is resized', () => {
    const resizes: (() => void)[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(onResize: () => void) {
          resizes.push(onResize)
        }
        observe() {}
        disconnect() {}
      },
    )
    render(<Feed items={['Call Priya', 'Email Dana']} />)
    expect(moreBelow()).toBeInTheDocument()
    size.shownHeight = 600
    act(() => resizes.forEach((onResize) => onResize()))
    expect(moreBelow()).not.toBeInTheDocument()
  })

  it('still follows scrolling in a browser without either observer', () => {
    vi.stubGlobal('MutationObserver', undefined)
    render(<Feed items={['Call Priya', 'Email Dana']} />)
    expect(moreBelow()).toBeInTheDocument()
    size.scrolled = 300
    fireEvent.scroll(screen.getByRole('list', { name: 'Feed' }))
    expect(moreBelow()).not.toBeInTheDocument()
  })
})
