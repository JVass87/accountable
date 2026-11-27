import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
import { activitySchema, contactSchema, makeDealSchema, organizationSchema, parseDollars } from './schemas'

/** The message for each field that fails, or {} when the values pass. */
function errorsOf(schema: z.ZodType, values: unknown): Record<string, string> {
  const result = schema.safeParse(values)
  if (result.success) return {}
  const errors: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const field = String(issue.path[0])
    errors[field] ??= issue.message
  }
  return errors
}

const today = '2026-11-27'

describe('organization form', () => {
  it('needs a name', () => {
    expect(errorsOf(organizationSchema, { name: '  ', website: '', industry: '', notes: '' })).toEqual({
      name: 'Enter a name.',
    })
  })

  it('accepts a name alone', () => {
    expect(errorsOf(organizationSchema, { name: 'Larkspur Learning', website: '', industry: '', notes: '' })).toEqual(
      {},
    )
  })

  it('keeps names to 200 characters', () => {
    const errors = errorsOf(organizationSchema, { name: 'x'.repeat(201), website: '', industry: '', notes: '' })
    expect(errors.name).toBe('Keep this to 200 characters or fewer.')
  })
})

describe('contact form', () => {
  const contact = { name: 'Dana Whitfield', organization_id: '3', email: '', phone: '', job_title: '', status: 'lead' }

  it('needs a name and an organization', () => {
    expect(errorsOf(contactSchema, { ...contact, name: '', organization_id: '' })).toEqual({
      name: 'Enter a name.',
      organization_id: 'Choose an organization.',
    })
  })

  it('checks the email looks like one', () => {
    expect(errorsOf(contactSchema, { ...contact, email: 'dana at meridian' })).toEqual({
      email: 'Enter an email address like name@example.com.',
    })
    expect(errorsOf(contactSchema, { ...contact, email: 'dana@meridian.example' })).toEqual({})
  })

  it('needs a status', () => {
    expect(errorsOf(contactSchema, { ...contact, status: '' })).toEqual({ status: 'Choose a status.' })
  })
})

describe('deal form', () => {
  const schema = makeDealSchema(today)
  const deal = {
    name: 'Route planning licences',
    organization_id: '7',
    contact_id: '19',
    stage: 'proposal',
    value_usd: '96,000',
    probability: '50',
    close_date: '2026-12-27',
  }

  it('accepts a whole deal', () => {
    expect(errorsOf(schema, deal)).toEqual({})
  })

  it('needs every field', () => {
    expect(
      errorsOf(schema, {
        ...deal,
        name: '',
        organization_id: '',
        contact_id: '',
        value_usd: '',
        probability: '',
        close_date: '',
      }),
    ).toEqual({
      name: 'Enter a name.',
      organization_id: 'Choose an organization.',
      contact_id: 'Choose a main contact.',
      value_usd: 'Enter a value in US dollars.',
      probability: 'Enter a probability from 0 to 100.',
      close_date: 'Choose a close date.',
    })
  })

  it('keeps value and probability in range', () => {
    expect(errorsOf(schema, { ...deal, value_usd: '100000001' }).value_usd).toBe(
      'Enter a value from $0 to $100,000,000.',
    )
    expect(errorsOf(schema, { ...deal, value_usd: '12.50' }).value_usd).toBe('Enter a value from $0 to $100,000,000.')
    expect(errorsOf(schema, { ...deal, probability: '101' }).probability).toBe('Enter a probability from 0 to 100.')
    expect(errorsOf(schema, { ...deal, value_usd: '$100,000,000', probability: '0' })).toEqual({})
  })

  it("won't let a won or lost deal close in the future", () => {
    expect(errorsOf(schema, { ...deal, stage: 'won', close_date: '2026-11-28' })).toEqual({
      close_date: "A won or lost deal can't close in the future.",
    })
    expect(errorsOf(schema, { ...deal, stage: 'lost', close_date: today })).toEqual({})
  })

  it('reads dollars typed in different ways', () => {
    expect(parseDollars('$48,000')).toBe(48000)
    expect(parseDollars('48000')).toBe(48000)
    expect(parseDollars('48k')).toBeNull()
  })
})

describe('activity form', () => {
  const activity = {
    kind: 'call',
    description: 'Intro call',
    occurred_at: '2026-11-27T10:00',
    follow_up_date: '',
    follow_up_done: false,
  }

  it('needs a type, a description and a time', () => {
    expect(errorsOf(activitySchema, { ...activity, kind: '', description: ' ', occurred_at: '' })).toEqual({
      kind: 'Choose a type.',
      description: 'Enter a description.',
      occurred_at: 'Choose a date and time.',
    })
  })

  it('accepts a follow-up date or none', () => {
    expect(errorsOf(activitySchema, activity)).toEqual({})
    expect(errorsOf(activitySchema, { ...activity, follow_up_date: '2026-12-02' })).toEqual({})
  })
})
