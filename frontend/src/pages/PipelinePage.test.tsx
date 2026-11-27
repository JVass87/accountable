import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useParams } from 'react-router'
import { Toaster, toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Deal, Pipeline, StageKey } from '../api/types'
import { STAGE_KEYS, usualProbability } from '../lib/stages'
import { contact, organization, renderWithData } from '../test-utils'
import { PipelinePage } from './PipelinePage'

// ---------- A fake backend ----------

type Answer = { status: number; body: unknown }
type Handler = Answer | ((body: unknown) => Answer | Promise<Answer>)
type Sent = { method: string; path: string; body: unknown }

const ok = (body: unknown): Answer => ({ status: 200, body })

/** An answer the backend holds back until `release` is called. */
function heldAnswer() {
  let release!: (answer: Answer) => void
  const answer = new Promise<Answer>((resolve) => (release = resolve))
  return { handler: () => answer, release }
}

/** Answers the app's requests from `routes`, keyed by method and path, and lists what was sent. */
function serve(routes: Record<string, Handler>): Sent[] {
  const sent: Sent[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = {
      method: init?.method ?? 'GET',
      path: String(input),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    }
    sent.push(request)
    const handler = routes[`${request.method} ${request.path}`] ?? { status: 404, body: { detail: 'Not found.' } }
    const answer = typeof handler === 'function' ? await handler(request.body) : handler
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return sent
}

// ---------- The board ----------

const stamp = '2026-11-01T10:00:00Z'

function deal(id: number, name: string, stage: StageKey, fields: Partial<Deal> = {}): Deal {
  const value = fields.value_usd ?? 10_000
  const probability = fields.probability ?? usualProbability(stage)
  return {
    id,
    name,
    stage,
    organization_id: 1,
    organization_name: 'Meridian Logistics',
    contact_id: 10,
    contact_name: 'Dana Whitfield',
    value_usd: value,
    probability,
    expected_revenue: (value * probability) / 100,
    close_date: '2026-12-15',
    is_late: false,
    board_position: 0,
    created_at: stamp,
    updated_at: stamp,
    ...fields,
  }
}

const portal = deal(1, 'Patient portal licences', 'new', {
  organization_name: 'Harbor Point Health',
  contact_name: 'Priya Raman',
  value_usd: 42_000,
})
const campus = deal(2, 'Campus licence, 2 years', 'new', { organization_name: 'Larkspur Learning', value_usd: 30_000 })
const platform = deal(3, 'Platform subscription, 3 years', 'qualified', { value_usd: 120_000 })
const fleet = deal(4, 'Fleet analytics add-on', 'qualified', {
  organization_name: 'Cobalt Freight',
  contact_name: 'Marcus Bell',
  value_usd: 18_000,
  close_date: '2026-11-20',
  is_late: true,
})
const rollout = deal(5, 'Store rollout, 40 sites', 'proposal', {
  organization_name: 'Bluestem Retail',
  value_usd: 60_000,
})
const planning = deal(6, 'Route planning licences', 'negotiation', { value_usd: 96_000 })
const banking = deal(7, 'Mobile banking licences', 'won', {
  organization_name: 'Tidewater Credit Union',
  value_usd: 50_000,
  close_date: '2026-11-10',
})

function pipeline(columns: Partial<Record<StageKey, Deal[]>>): Pipeline {
  return { columns: STAGE_KEYS.map((stage) => ({ stage, deals: columns[stage] ?? [] })) }
}

// Open pipeline: $366,000 in 6 deals, $138,000 expected, 1 late.
const BOARD = pipeline({
  new: [portal, campus],
  qualified: [platform, fleet],
  proposal: [rollout],
  negotiation: [planning],
  won: [banking],
})

const meridian = organization(1, 'Meridian Logistics')
const dana = contact(10, 'Dana Whitfield', meridian)

function DealOpened() {
  return <h1>Deal {useParams().id}</h1>
}

/** The pipeline page, with the backend answering from `routes` and the board from `board`. */
function renderPipeline(board: Pipeline = BOARD, routes: Record<string, Handler> = {}) {
  const sent = serve({
    'GET /api/pipeline': ok(board),
    'GET /api/dashboard': ok({ overdue_count: 0 }),
    'GET /api/organizations': ok([meridian]),
    'GET /api/contacts': ok([dana]),
    ...routes,
  })
  renderWithData(
    <>
      <Routes>
        <Route path="/" element={<PipelinePage />} />
        <Route path="/deals/:id" element={<DealOpened />} />
      </Routes>
      <Toaster />
    </>,
    { organizations: [meridian], contacts: [dana] },
  )
  return { moves: () => sent.filter((request) => request.method === 'POST') }
}

// ---------- Reading the page ----------

const column = (stage: string) => screen.getByRole('region', { name: `${stage} column` })

/** The total value and expected revenue under a column's heading. */
const columnFigures = (stage: string) => ({
  total: within(column(stage)).getByTestId('column-total').textContent,
  expected: within(column(stage)).getByTestId('column-expected').textContent,
})

/** The cards in a column, top to bottom, by their names. */
const cardsIn = (stage: string) =>
  within(screen.getByRole('list', { name: `${stage} deals` }))
    .queryAllByRole('button')
    .map((card) => card.getAttribute('aria-label'))

const card = (name: string, organization: string) => screen.getByRole('button', { name: `${name}, ${organization}` })

/** A figure in the band, such as "Expected revenue": the definition after its term. */
const bandFigure = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent

/**
 * What dnd-kit says to screen readers from now on, in order. Each message replaces the last in
 * its live region, sometimes within one render, so the replaced ones are read from the changes.
 */
async function listenToAnnouncements(): Promise<string[]> {
  const region = await screen.findByRole('status')
  const said: string[] = []
  const note = (text: string | null) => {
    if (text && said.at(-1) !== text) said.push(text)
  }
  new MutationObserver((changes) => {
    for (const change of changes) if (change.type === 'characterData') note(change.oldValue)
    note(region.textContent)
  }).observe(region, { subtree: true, childList: true, characterData: true, characterDataOldValue: true })
  return said
}

// ---------- Laying out the board ----------

const COLUMN_STEP = 170
const COLUMN_WIDTH = 160
const LIST_TOP = 120
const CARD_HEIGHT = 60
const LIST_HEIGHT = 480

const rect = (left: number, top: number, width: number, height: number) =>
  ({
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  }) as DOMRect

/** Where a browser would put an element: six columns side by side, each card a row in its column. */
function layoutOf(element: Element): DOMRect {
  // dnd-kit's lifted card, placed where the card was picked up.
  const lifted = element.closest<HTMLElement>('[style*="position: fixed"]')
  if (lifted) {
    const { left, top, width, height } = lifted.style
    return rect(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height))
  }
  const board = element.closest('[data-testid="board"]')
  if (!board) return rect(0, 0, 0, 0)
  if (element === board) return rect(0, 0, STAGE_KEYS.length * COLUMN_STEP, LIST_TOP + LIST_HEIGHT)
  const left = Array.from(board.children).indexOf(element.closest('section')!) * COLUMN_STEP
  const row = element.closest('li')
  if (row) {
    const top = LIST_TOP + Array.from(row.parentElement!.children).indexOf(row) * CARD_HEIGHT
    return rect(left, top, COLUMN_WIDTH, CARD_HEIGHT)
  }
  if (element.tagName === 'UL') return rect(left, LIST_TOP, COLUMN_WIDTH, LIST_HEIGHT)
  return rect(left, 0, COLUMN_WIDTH, LIST_TOP + LIST_HEIGHT)
}

/** The middle of a card's place: its column (0 is New) and its row (0 is the top card). */
const spot = (columnIndex: number, row: number) => ({
  clientX: columnIndex * COLUMN_STEP + COLUMN_WIDTH / 2,
  clientY: LIST_TOP + row * CARD_HEIGHT + CARD_HEIGHT / 2,
})

type Spot = ReturnType<typeof spot>

/**
 * Presses on the card at `from`, moves past dnd-kit's 6px threshold, then along `path`, and lets go.
 * Plain pointer events, because user-event keeps a text selection from where the button went down,
 * and that fails once the card moves to another column and its element is replaced.
 */
async function drag(from: Spot, path: Spot[]) {
  const pointer = { pointerId: 1, isPrimary: true, button: 0 }
  fireEvent.pointerDown(cardAt(from), { ...pointer, buttons: 1, ...from })
  for (const to of [{ clientX: from.clientX + 8, clientY: from.clientY + 8 }, ...path]) {
    fireEvent.pointerMove(document, { ...pointer, buttons: 1, ...to })
  }
  fireEvent.pointerUp(document, { ...pointer, buttons: 0, ...path.at(-1) })
  // dnd-kit handles the drop a moment after the button goes up.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

/** The card at a spot: jsdom has no hit testing, so it's found from the layout. */
function cardAt({ clientX, clientY }: Spot): Element {
  const cards = screen.getAllByTestId('deal-card')
  const found = cards.find((li) => {
    const r = layoutOf(li)
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom
  })
  return within(found as HTMLElement).getByRole('button')
}

// ---------- Tests ----------

// The clock stands still, so "just after a drop" is exact. Each test starts a minute after the last.
let now = new Date(2026, 10, 27, 9, 0).getTime()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime((now += 60_000))
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return layoutOf(this)
  })
})

afterEach(() => {
  toast.dismiss()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('PipelinePage', () => {
  it('says it’s loading until the board arrives', async () => {
    renderPipeline()
    expect(screen.getByText('Loading the pipeline…')).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'New column' })).toBeInTheDocument()
    expect(screen.queryByText('Loading the pipeline…')).not.toBeInTheDocument()
  })

  it('shows the open pipeline’s figures and how its value splits by stage', async () => {
    renderPipeline()
    await screen.findByRole('region', { name: 'New column' })
    expect(bandFigure('Open pipeline')).toBe('$366,000')
    expect(bandFigure('Expected revenue')).toBe('$138,000')
    expect(bandFigure('Open deals')).toBe('6')
    expect(bandFigure('Late')).toBe('1')
    expect(screen.getByRole('img', { name: /^Open pipeline by stage/ })).toHaveAccessibleName(
      'Open pipeline by stage: New 20%, Qualified 38%, Proposal 16%, Negotiation 26%',
    )
  })

  it('leaves a stage with no value out of the split, and shows none when nothing is open', async () => {
    renderPipeline(pipeline({ new: [portal], won: [banking] }))
    await screen.findByRole('region', { name: 'New column' })
    expect(screen.getByRole('img', { name: /^Open pipeline by stage/ })).toHaveAccessibleName(
      'Open pipeline by stage: New 100%',
    )
  })

  it('shows zeros and no split when nothing is open', async () => {
    renderPipeline(pipeline({ won: [banking] }))
    await screen.findByRole('region', { name: 'New column' })
    expect(bandFigure('Open pipeline')).toBe('$0')
    expect(bandFigure('Late')).toBe('0')
    expect(screen.queryByRole('img', { name: /^Open pipeline by stage/ })).not.toBeInTheDocument()
    expect(within(column('New')).getByText('No deals here yet')).toBeInTheDocument()
  })

  it('shows each column’s cards and figures, and Won and Lost cover the last 30 days', async () => {
    renderPipeline()
    await screen.findByRole('region', { name: 'New column' })
    expect(cardsIn('New')).toEqual([
      'Patient portal licences, Harbor Point Health',
      'Campus licence, 2 years, Larkspur Learning',
    ])
    expect(within(column('New')).getByRole('heading')).toHaveTextContent('New2 deals')
    expect(columnFigures('New')).toEqual({ total: '$72,000', expected: '$3,600' })
    expect(within(column('New')).getByText('Expected', { exact: false })).toHaveTextContent('Expected $3,600')
    expect(within(column('Proposal')).getByRole('heading')).toHaveTextContent('Proposal1 deal')
    expect(within(column('Won')).getByText('Closed in the last 30 days')).toBeInTheDocument()
    expect(within(column('Lost')).getByText('Closed in the last 30 days')).toBeInTheDocument()
    expect(within(column('Negotiation')).queryByText('Closed in the last 30 days')).not.toBeInTheDocument()
  })

  it('shows a card’s organization, value, probability, close date and contact’s initials, and Late when late', async () => {
    renderPipeline()
    const portalCard = await screen.findByRole('button', { name: 'Patient portal licences, Harbor Point Health' })
    expect(portalCard).toHaveTextContent('Patient portal licencesPRHarbor Point Health$42,0005%Dec 15')
    expect(portalCard).not.toHaveTextContent('Late')
    expect(card('Fleet analytics add-on', 'Cobalt Freight')).toHaveTextContent('Late')
    expect(card('Fleet analytics add-on', 'Cobalt Freight')).toHaveTextContent('Nov 20')
  })

  it('opens the deal on a click', async () => {
    renderPipeline()
    await userEvent.click(await screen.findByRole('button', { name: 'Store rollout, 40 sites, Bluestem Retail' }))
    expect(screen.getByRole('heading', { name: 'Deal 5' })).toBeInTheDocument()
  })

  it('opens the deal on Enter', async () => {
    renderPipeline()
    const campusCard = await screen.findByRole('button', { name: 'Campus licence, 2 years, Larkspur Learning' })
    act(() => campusCard.focus())
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('heading', { name: 'Deal 2' })).toBeInTheDocument()
  })

  it('“Add deal” in a column opens the form at that stage, and Cancel closes it', async () => {
    renderPipeline()
    await userEvent.click(await screen.findByRole('button', { name: 'Add deal in Proposal' }))
    const form = screen.getByRole('dialog', { name: 'Add deal' })
    expect(within(form).getByLabelText('Stage')).toHaveValue('proposal')
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

/** Focuses a card, once the board is showing, and picks it up with Space. */
async function pickUp(name: string, organization: string) {
  const picked = await screen.findByRole('button', { name: `${name}, ${organization}` })
  act(() => picked.focus())
  await userEvent.keyboard('[Space]')
}

const saved = (deal: Deal, newCustomer: string | null = null) => ok({ ...deal, new_customer_name: newCustomer })

describe('moving a card with the keyboard', () => {
  it('Space picks it up, Right moves it to the next column at the same height, and Space drops it', async () => {
    const { moves } = renderPipeline(BOARD, { 'POST /api/deals/1/move': heldAnswer().handler })
    const said = await listenToAnnouncements()
    await pickUp('Patient portal licences', 'Harbor Point Health')
    await userEvent.keyboard('[ArrowRight]')
    await userEvent.keyboard('[Space]')

    expect(said).toEqual(
      expect.arrayContaining([
        "Picked up Patient portal licences. It's in New, position 1 of 2.",
        'Patient portal licences is now in Qualified, position 1 of 3.',
        'Patient portal licences was dropped in Qualified, position 1 of 3.',
      ]),
    )
    expect(cardsIn('New')).toEqual(['Campus licence, 2 years, Larkspur Learning'])
    expect(cardsIn('Qualified')).toEqual([
      'Patient portal licences, Harbor Point Health',
      'Platform subscription, 3 years, Meridian Logistics',
      'Fleet analytics add-on, Cobalt Freight',
    ])
    expect(moves()).toEqual([
      { method: 'POST', path: '/api/deals/1/move', body: { stage: 'qualified', before_deal_id: 3 } },
    ])
  })

  it('updates the column and board figures before the backend answers', async () => {
    const answer = heldAnswer()
    const movedPortal: Deal = { ...portal, stage: 'qualified', probability: 20, expected_revenue: 8_400 }
    const moved = pipeline({
      new: [campus],
      qualified: [movedPortal, platform, fleet],
      proposal: [rollout],
      negotiation: [planning],
      won: [banking],
    })
    let backendBoard = BOARD
    renderPipeline(BOARD, {
      'GET /api/pipeline': () => ok(backendBoard),
      'POST /api/deals/1/move': answer.handler,
    })
    await pickUp('Patient portal licences', 'Harbor Point Health')
    await userEvent.keyboard('[ArrowRight]')
    await userEvent.keyboard('[Space]')

    expect(columnFigures('New')).toEqual({ total: '$30,000', expected: '$1,500' })
    expect(columnFigures('Qualified')).toEqual({ total: '$180,000', expected: '$36,000' })
    expect(within(column('Qualified')).getByRole('heading')).toHaveTextContent('Qualified3 deals')
    expect(bandFigure('Expected revenue')).toBe('$144,300')
    expect(bandFigure('Open pipeline')).toBe('$366,000')
    expect(card('Patient portal licences', 'Harbor Point Health')).toHaveTextContent('20%')

    // Once the backend agrees, its board says the same.
    backendBoard = moved
    answer.release(saved(movedPortal))
    await vi.waitFor(() => expect(cardsIn('Qualified')[0]).toBe('Patient portal licences, Harbor Point Health'))
    expect(bandFigure('Expected revenue')).toBe('$144,300')
    expect(screen.queryByText(/is now a customer/)).not.toBeInTheDocument()
  })

  it('Right into an empty column puts the card in it', async () => {
    const { moves } = renderPipeline(BOARD, { 'POST /api/deals/7/move': heldAnswer().handler })
    const said = await listenToAnnouncements()
    await pickUp('Mobile banking licences', 'Tidewater Credit Union')
    await userEvent.keyboard('[ArrowRight]')
    await userEvent.keyboard('[Space]')
    expect(said).toContain('Mobile banking licences was dropped in Lost, position 1 of 1.')
    expect(cardsIn('Lost')).toEqual(['Mobile banking licences, Tidewater Credit Union'])
    expect(moves()).toEqual([
      { method: 'POST', path: '/api/deals/7/move', body: { stage: 'lost', before_deal_id: null } },
    ])
  })

  it('Up and Down move the card within its column', async () => {
    const { moves } = renderPipeline(BOARD, { 'POST /api/deals/2/move': heldAnswer().handler })
    await pickUp('Campus licence, 2 years', 'Larkspur Learning')
    await userEvent.keyboard('[ArrowUp]')
    await userEvent.keyboard('[Space]')
    expect(cardsIn('New')).toEqual([
      'Campus licence, 2 years, Larkspur Learning',
      'Patient portal licences, Harbor Point Health',
    ])
    expect(moves()).toEqual([{ method: 'POST', path: '/api/deals/2/move', body: { stage: 'new', before_deal_id: 1 } }])
  })

  it('Left from the first column and Right from the last leave the card where it was', async () => {
    const lostDeal = deal(8, 'Kiosk pilot', 'lost', { organization_name: 'Kestrel Foods', close_date: '2026-11-12' })
    const { moves } = renderPipeline(pipeline({ new: [portal, campus], lost: [lostDeal] }))
    const said = await listenToAnnouncements()
    await pickUp('Patient portal licences', 'Harbor Point Health')
    await userEvent.keyboard('[ArrowLeft]')
    await userEvent.keyboard('[Space]')
    await pickUp('Kiosk pilot', 'Kestrel Foods')
    await userEvent.keyboard('[ArrowRight]')
    await userEvent.keyboard('[Space]')
    expect(said).toEqual(
      expect.arrayContaining([
        'Patient portal licences was dropped in New, position 1 of 2.',
        'Kiosk pilot was dropped in Lost, position 1 of 1.',
      ]),
    )
    expect(cardsIn('New')[0]).toBe('Patient portal licences, Harbor Point Health')
    expect(moves()).toEqual([])
  })

  it('Escape puts the card back where it was', async () => {
    const { moves } = renderPipeline()
    const said = await listenToAnnouncements()
    await pickUp('Patient portal licences', 'Harbor Point Health')
    await userEvent.keyboard('[ArrowRight]')
    await userEvent.keyboard('[Escape]')
    expect(said).toContain('Cancelled. Patient portal licences is back where it was.')
    expect(cardsIn('New')).toEqual([
      'Patient portal licences, Harbor Point Health',
      'Campus licence, 2 years, Larkspur Learning',
    ])
    expect(moves()).toEqual([])
  })

  it('when the backend refuses the move, the card goes back and a message says why', async () => {
    renderPipeline(BOARD, {
      'POST /api/deals/1/move': { status: 409, body: { detail: 'That move was refused.', fields: {} } },
    })
    await pickUp('Patient portal licences', 'Harbor Point Health')
    await userEvent.keyboard('[ArrowRight]')
    await userEvent.keyboard('[Space]')
    expect(await screen.findByText('The card went back where it was. That move was refused.')).toBeInTheDocument()
    expect(cardsIn('New')).toEqual([
      'Patient portal licences, Harbor Point Health',
      'Campus licence, 2 years, Larkspur Learning',
    ])
    expect(bandFigure('Expected revenue')).toBe('$138,000')
  })

  it('moving a deal to Won says who has become a customer', async () => {
    renderPipeline(BOARD, {
      'POST /api/deals/6/move': saved({ ...planning, stage: 'won', probability: 100 }, 'Dana Whitfield'),
    })
    await pickUp('Route planning licences', 'Meridian Logistics')
    await userEvent.keyboard('[ArrowRight]')
    await userEvent.keyboard('[Space]')
    expect(await screen.findByText('Marked as won. Dana Whitfield is now a customer.')).toBeInTheDocument()
  })

  it('Enter just after a drop doesn’t open the deal, but a moment later it does', async () => {
    renderPipeline()
    await pickUp('Patient portal licences', 'Harbor Point Health')
    await userEvent.keyboard('[Space]')
    await userEvent.keyboard('{Enter}')
    expect(screen.queryByRole('heading', { name: 'Deal 1' })).not.toBeInTheDocument()

    vi.setSystemTime(Date.now() + 1_000)
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('heading', { name: 'Deal 1' })).toBeInTheDocument()
  })
})

describe('dragging a card with the mouse', () => {
  /** Halfway across the gap between a column and the next. */
  const gapAfter = (columnIndex: number, row: number) => ({
    clientX: columnIndex * COLUMN_STEP + COLUMN_WIDTH + (COLUMN_STEP - COLUMN_WIDTH) / 2,
    clientY: spot(columnIndex, row).clientY,
  })

  it('dropped on a card in another column, it goes just above that card', async () => {
    const { moves } = renderPipeline(BOARD, { 'POST /api/deals/1/move': heldAnswer().handler })
    await screen.findByRole('region', { name: 'New column' })
    await drag(spot(0, 0), [spot(1, 1)])
    expect(cardsIn('Qualified')).toEqual([
      'Platform subscription, 3 years, Meridian Logistics',
      'Patient portal licences, Harbor Point Health',
      'Fleet analytics add-on, Cobalt Freight',
    ])
    expect(moves()).toEqual([
      { method: 'POST', path: '/api/deals/1/move', body: { stage: 'qualified', before_deal_id: 4 } },
    ])
  })

  it('dragged higher in its own column, it goes above the card it’s dropped on', async () => {
    const { moves } = renderPipeline(BOARD, { 'POST /api/deals/2/move': heldAnswer().handler })
    await screen.findByRole('region', { name: 'New column' })
    await drag(spot(0, 1), [spot(0, 0)])
    expect(cardsIn('New')).toEqual([
      'Campus licence, 2 years, Larkspur Learning',
      'Patient portal licences, Harbor Point Health',
    ])
    expect(moves()).toEqual([{ method: 'POST', path: '/api/deals/2/move', body: { stage: 'new', before_deal_id: 1 } }])
  })

  it('dropped below the last card of a column, it goes to the bottom', async () => {
    const { moves } = renderPipeline(BOARD, { 'POST /api/deals/1/move': heldAnswer().handler })
    await screen.findByRole('region', { name: 'New column' })
    await drag(spot(0, 0), [spot(2, 2)])
    expect(cardsIn('Proposal')).toEqual([
      'Store rollout, 40 sites, Bluestem Retail',
      'Patient portal licences, Harbor Point Health',
    ])
    expect(moves()).toEqual([
      { method: 'POST', path: '/api/deals/1/move', body: { stage: 'proposal', before_deal_id: null } },
    ])
  })

  it('in the gap between two columns, it keeps its last target', async () => {
    const { moves } = renderPipeline(BOARD, { 'POST /api/deals/1/move': heldAnswer().handler })
    await screen.findByRole('region', { name: 'New column' })
    await drag(spot(0, 0), [spot(1, 0), gapAfter(1, 0)])
    expect(cardsIn('Qualified')[0]).toBe('Patient portal licences, Harbor Point Health')
    expect(cardsIn('Proposal')).toEqual(['Store rollout, 40 sites, Bluestem Retail'])
    expect(moves()).toEqual([
      { method: 'POST', path: '/api/deals/1/move', body: { stage: 'qualified', before_deal_id: 3 } },
    ])
  })

  it('dragged off the board, it goes back where it was', async () => {
    const { moves } = renderPipeline()
    const said = await listenToAnnouncements()
    const offTheBoard = { clientX: spot(1, 0).clientX, clientY: LIST_TOP + LIST_HEIGHT + 40 }
    await drag(spot(0, 0), [spot(1, 0), offTheBoard])
    expect(said).toEqual(
      expect.arrayContaining([
        'Patient portal licences is no longer over a column.',
        'Patient portal licences was dropped back where it was.',
      ]),
    )
    expect(cardsIn('New')[0]).toBe('Patient portal licences, Harbor Point Health')
    expect(cardsIn('Qualified')).toHaveLength(2)
    expect(moves()).toEqual([])
  })

  it('dropped where it started, nothing changes and the deal doesn’t open', async () => {
    const { moves } = renderPipeline()
    await screen.findByRole('region', { name: 'New column' })
    await drag(spot(0, 0), [spot(0, 0)])
    // The browser clicks the card the drag ended on.
    fireEvent.click(card('Patient portal licences', 'Harbor Point Health'))
    expect(cardsIn('New')[0]).toBe('Patient portal licences, Harbor Point Health')
    expect(moves()).toEqual([])
    expect(screen.queryByRole('heading', { name: 'Deal 1' })).not.toBeInTheDocument()
  })
})
