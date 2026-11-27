import { z } from 'zod'
import type { Day } from '../api/types'

// The four forms' checks, with the messages of spec 3.12. They match the backend's,
// so a form shows the same words whichever side spots the problem.

export const MESSAGES = {
  name: 'Enter a name.',
  tooLong: 'Keep this to 200 characters or fewer.',
  organization: 'Choose an organization.',
  contact: 'Choose a main contact.',
  status: 'Choose a status.',
  stage: 'Choose a stage.',
  value: 'Enter a value in US dollars.',
  valueRange: 'Enter a value from $0 to $100,000,000.',
  probability: 'Enter a probability from 0 to 100.',
  closeDate: 'Choose a close date.',
  closedInFuture: "A won or lost deal can't close in the future.",
  email: 'Enter an email address like name@example.com.',
  kind: 'Choose a type.',
  description: 'Enter a description.',
  occurredAt: 'Choose a date and time.',
} as const

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_VALUE = 100_000_000

const name = z.string().trim().min(1, { error: MESSAGES.name }).max(200, { error: MESSAGES.tooLong })
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Keep this to ${max} characters or fewer.` })

export const organizationSchema = z.object({
  name,
  website: optional(500),
  industry: optional(200),
  notes: optional(10_000),
})
export type OrganizationValues = z.infer<typeof organizationSchema>

export const contactSchema = z.object({
  name,
  organization_id: z.string().min(1, { error: MESSAGES.organization }),
  email: optional(320).refine((v) => v === '' || EMAIL.test(v), { error: MESSAGES.email }),
  phone: optional(200),
  job_title: optional(200),
  status: z.enum(['lead', 'qualified', 'customer'], { error: MESSAGES.status }),
})
export type ContactValues = z.infer<typeof contactSchema>

/** "48000", "$48,000" or "48,000" as whole dollars, or null if it isn't one. */
export function parseDollars(text: string): number | null {
  const plain = text.replace(/[$,\s]/g, '')
  if (!/^\d+$/.test(plain)) return null
  return Number(plain)
}

export function makeDealSchema(today: Day) {
  return z
    .object({
      name,
      organization_id: z.string().min(1, { error: MESSAGES.organization }),
      contact_id: z.string().min(1, { error: MESSAGES.contact }),
      stage: z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'], { error: MESSAGES.stage }),
      value_usd: z
        .string()
        .trim()
        .min(1, { error: MESSAGES.value })
        .refine(
          (v) => {
            const n = parseDollars(v)
            return n !== null && n <= MAX_VALUE
          },
          { error: MESSAGES.valueRange },
        ),
      probability: z
        .string()
        .trim()
        .refine((v) => /^\d+$/.test(v) && Number(v) <= 100, { error: MESSAGES.probability }),
      close_date: z.string().min(1, { error: MESSAGES.closeDate }),
    })
    .superRefine((values, ctx) => {
      if ((values.stage === 'won' || values.stage === 'lost') && values.close_date > today) {
        ctx.addIssue({ code: 'custom', path: ['close_date'], message: MESSAGES.closedInFuture })
      }
    })
}
export type DealValues = z.infer<ReturnType<typeof makeDealSchema>>

export const activitySchema = z.object({
  kind: z.enum(['note', 'call', 'email'], { error: MESSAGES.kind }),
  description: z.string().trim().min(1, { error: MESSAGES.description }).max(10_000),
  occurred_at: z.string().min(1, { error: MESSAGES.occurredAt }),
  follow_up_date: z.string(),
  follow_up_done: z.boolean(),
})
export type ActivityValues = z.infer<typeof activitySchema>

/** Optional text: empty means none. */
export const orNull = (text: string): string | null => (text.trim() === '' ? null : text.trim())
