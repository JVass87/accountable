import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CompactList, CompactRow, DetailList, Panel } from './Panel'

describe('Panel', () => {
  it('is a region named by its title, with its subtitle and what’s beside the title', () => {
    render(
      <Panel title="Follow-ups" subtitle="Every follow-up that isn't done" aside={<span>2 overdue</span>}>
        <p>Call Priya</p>
      </Panel>,
    )
    const panel = screen.getByRole('region', { name: 'Follow-ups' })
    expect(within(panel).getByRole('heading', { level: 2, name: 'Follow-ups' })).toBeInTheDocument()
    expect(panel).toHaveTextContent("Every follow-up that isn't done")
    expect(panel).toHaveTextContent('2 overdue')
    expect(panel).toHaveTextContent('Call Priya')
  })

  it('without a title, has no heading and isn’t a named region', () => {
    render(
      <Panel as="div" aria-label="Loading">
        <p>Loading the pipeline…</p>
      </Panel>,
    )
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(screen.getByText('Loading the pipeline…')).toBeInTheDocument()
  })
})

describe('DetailList', () => {
  it('pairs each label with its value, and shows a dash for a missing one', () => {
    render(
      <DetailList
        items={[
          { label: 'Website', value: 'meridian.example' },
          { label: 'Industry', value: null },
        ]}
      />,
    )
    const terms = screen.getAllByRole('term').map((term) => term.textContent)
    const values = screen.getAllByRole('definition').map((value) => value.textContent)
    expect(terms).toEqual(['Website', 'Industry'])
    expect(values).toEqual(['meridian.example', '–'])
  })
})

describe('CompactList', () => {
  it('lists its rows, each with what’s beside it', () => {
    render(
      <CompactList empty="No contacts yet.">
        {[
          <CompactRow key={1} aside={<span>Customer</span>}>
            Dana Whitfield
          </CompactRow>,
          <CompactRow key={2}>Raj Mehta</CompactRow>,
        ]}
      </CompactList>,
    )
    const rows = screen.getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual(['Dana WhitfieldCustomer', 'Raj Mehta'])
    expect(screen.queryByText('No contacts yet.')).not.toBeInTheDocument()
  })

  it('says so when there are no rows', () => {
    render(<CompactList empty="No contacts yet.">{[]}</CompactList>)
    expect(screen.getByText('No contacts yet.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})
