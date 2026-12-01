// Types matching backend/accountable/schemas.py.

export type StageKey = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost'
export type StatusKey = 'lead' | 'qualified' | 'customer'
export type LoggedKind = 'note' | 'call' | 'email'
export type ActivityKind = LoggedKind | 'stage_change'

/** A date as `YYYY-MM-DD`. */
export type Day = string
/** A time as ISO 8601 in UTC. */
export type Instant = string

export type Ref = { id: number; name: string }

/** A person on a record: their full name, or their email address (spec 3.14). */
export type PersonRef = { id: string; name: string }

/** When a record was added and last changed, and by whom. */
export type Recorded = {
  created_at: Instant
  updated_at: Instant
  created_by: PersonRef
  updated_by: PersonRef
}

/** The signed-in person (`GET /api/me`). */
export type Me = { id: string; email: string; full_name: string | null }

/** What the sign-in screen needs before anyone has signed in (`GET /api/config`). */
export type Config = {
  sign_in: 'supabase' | 'test'
  supabase_url: string | null
  supabase_publishable_key: string | null
  time_zone: string
}

export type Organization = {
  id: number
  name: string
  website: string | null
  industry: string | null
  notes: string | null
  contact_count: number
  open_deal_count: number
  open_pipeline: number
} & Recorded

export type Contact = {
  id: number
  name: string
  email: string | null
  phone: string | null
  job_title: string | null
  status: StatusKey
  organization_id: number
  organization_name: string
} & Recorded

export type Deal = {
  id: number
  name: string
  organization_id: number
  organization_name: string
  contact_id: number
  contact_name: string
  stage: StageKey
  value_usd: number
  probability: number
  expected_revenue: number
  close_date: Day
  is_late: boolean
  board_position: number
} & Recorded

export type DealSaved = Deal & { new_customer_name: string | null }

export type Activity = {
  id: number
  kind: ActivityKind
  contact_id: number | null
  contact_name: string | null
  deal_id: number | null
  deal_name: string | null
  organization_id: number
  organization_name: string
  description: string
  occurred_at: Instant
  follow_up_date: Day | null
  follow_up_done: boolean
  from_stage: StageKey | null
  to_stage: StageKey | null
} & Recorded

export type OrganizationInput = {
  name: string
  website: string | null
  industry: string | null
  notes: string | null
}

export type ContactInput = {
  name: string
  organization_id: number
  email: string | null
  phone: string | null
  job_title: string | null
  status: StatusKey
}

export type DealInput = {
  name: string
  organization_id: number
  contact_id: number
  stage: StageKey
  value_usd: number
  probability: number
  close_date: Day
}

export type ActivityInput = {
  kind: LoggedKind
  contact_id?: number | null
  deal_id?: number | null
  description: string
  occurred_at: Instant
  follow_up_date: Day | null
  follow_up_done: boolean
}

export type OrganizationDeleteCheck = { contacts: number; deals: number; activities: number }
export type ContactDeleteCheck = { activities: number; blocking_deals: Ref[] }
export type DealDeleteCheck = { activities: number }

export type PipelineColumn = { stage: StageKey; deals: Deal[] }
export type Pipeline = { columns: PipelineColumn[] }

export type Headline = {
  revenue_won_this_month: number
  revenue_won_last_month: number
  deals_won_this_month: number
  open_pipeline: number
  open_deal_count: number
  late_deal_count: number
  expected_revenue: number
  expected_share: number | null
  win_rate: number | null
  win_rate_won: number
  win_rate_closed: number
}

export type FunnelStep = { stage: StageKey; value: number; deals: number; share: number | null }

export type Dashboard = {
  today: Day
  headline: Headline
  revenue_by_month: { month: string; value: number }[]
  deals_by_month: { month: string; won: number; lost: number }[]
  funnel: FunnelStep[]
  follow_ups: { overdue: Activity[]; today: Activity[]; upcoming: Activity[] }
  recent_activity: Activity[]
  overdue_count: number
}

export type RecordKind = 'organizations' | 'contacts' | 'deals'
