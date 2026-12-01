import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AddedBy } from './AddedBy'

const maya = { id: 'user-maya', name: 'Maya Ito' }
const leo = { id: 'user-leo', name: 'Leo Martins' }

describe('AddedBy', () => {
  it('says who added the record and when, and no more until it has changed', () => {
    const added = '2026-11-20T10:00:00Z'
    render(<AddedBy record={{ created_at: added, updated_at: added, created_by: maya, updated_by: maya }} />)
    expect(screen.getByTestId('added-by')).toHaveTextContent(/^Added by Maya Ito on Nov 20, 2026\.$/)
  })

  it('says who changed it last and when, once it has', () => {
    render(
      <AddedBy
        record={{
          created_at: '2026-11-20T10:00:00Z',
          updated_at: '2026-11-27T09:30:00Z',
          created_by: maya,
          updated_by: leo,
        }}
      />,
    )
    expect(screen.getByTestId('added-by')).toHaveTextContent(
      'Added by Maya Ito on Nov 20, 2026. Last changed by Leo Martins on Nov 27, 2026.',
    )
  })

  it('dates each by the team’s day, not this computer’s', () => {
    // 11:30 PM in UTC is already the next day in Paris.
    const late = '2026-11-20T23:30:00Z'
    render(<AddedBy record={{ created_at: late, updated_at: late, created_by: maya, updated_by: maya }} />)
    expect(screen.getByTestId('added-by')).toHaveTextContent('Added by Maya Ito on Nov 21, 2026.')
  })
})
