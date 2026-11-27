import { type QueryClient, type QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { moveCard } from '../lib/pipeline'
import { api } from './client'
import type {
  Activity,
  ActivityInput,
  Contact,
  ContactDeleteCheck,
  ContactInput,
  Dashboard,
  Deal,
  DealDeleteCheck,
  DealInput,
  DealSaved,
  Organization,
  OrganizationDeleteCheck,
  OrganizationInput,
  Pipeline,
  RecordKind,
  StageKey,
} from './types'

export const keys = {
  organizations: ['organizations'] as const,
  contacts: ['contacts'] as const,
  deals: ['deals'] as const,
  pipeline: ['pipeline'] as const,
  dashboard: ['dashboard'] as const,
  timeline: (kind: RecordKind, id: number) => ['timeline', kind, id] as const,
  deleteCheck: (kind: RecordKind, id: number) => ['delete-check', kind, id] as const,
}

// ---------- Reads ----------

export const useOrganizations = () =>
  useQuery({ queryKey: keys.organizations, queryFn: () => api.get<Organization[]>('/organizations') })

export const useContacts = () => useQuery({ queryKey: keys.contacts, queryFn: () => api.get<Contact[]>('/contacts') })

export const useDeals = () => useQuery({ queryKey: keys.deals, queryFn: () => api.get<Deal[]>('/deals') })

export const usePipeline = () => useQuery({ queryKey: keys.pipeline, queryFn: () => api.get<Pipeline>('/pipeline') })

export const useDashboard = () =>
  useQuery({ queryKey: keys.dashboard, queryFn: () => api.get<Dashboard>('/dashboard') })

/** A record's timeline. Only asked for while the record is known to exist. */
export const useTimeline = (kind: RecordKind, id: number, enabled = true) =>
  useQuery({
    queryKey: keys.timeline(kind, id),
    queryFn: () => api.get<Activity[]>(`/${kind}/${id}/timeline`),
    enabled,
  })

type DeleteChecks = {
  organizations: OrganizationDeleteCheck
  contacts: ContactDeleteCheck
  deals: DealDeleteCheck
}

/** What deleting a record would also delete. Loaded each time the delete dialog opens. */
export const useDeleteCheck = <K extends RecordKind>(kind: K, id: number, enabled: boolean) =>
  useQuery({
    queryKey: keys.deleteCheck(kind, id),
    queryFn: () => api.get<DeleteChecks[K]>(`/${kind}/${id}/delete-check`),
    enabled,
    staleTime: 0,
    gcTime: 0,
  })

// ---------- After a write ----------

const REFRESHED: QueryKey[] = [
  keys.organizations,
  keys.contacts,
  keys.deals,
  keys.pipeline,
  keys.dashboard,
  ['timeline'],
]

/**
 * After any change, everything it can affect is fetched again (spec 4.4): tables,
 * record pages, timelines, the pipeline and the dashboard. Queries that aren't on
 * screen are marked stale and fetched when they next are.
 */
export function refreshAfterWrite(queryClient: QueryClient, skip?: (key: QueryKey) => boolean): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: (query) =>
      REFRESHED.some((prefix) => prefix.every((part, i) => query.queryKey[i] === part)) &&
      !(skip?.(query.queryKey) ?? false),
  })
}

/**
 * After a delete: take the record out of the cached lists at once, so its page stops
 * asking for it, then refresh everything except the deleted record's own queries.
 */
async function afterDelete(queryClient: QueryClient, kind: RecordKind, id: number): Promise<void> {
  const listKey = kind === 'organizations' ? keys.organizations : kind === 'contacts' ? keys.contacts : keys.deals
  queryClient.setQueryData<{ id: number }[]>(listKey, (rows) => rows?.filter((row) => row.id !== id))
  if (kind === 'organizations') {
    queryClient.setQueryData<Contact[]>(keys.contacts, (rows) => rows?.filter((c) => c.organization_id !== id))
    queryClient.setQueryData<Deal[]>(keys.deals, (rows) => rows?.filter((d) => d.organization_id !== id))
  }
  queryClient.removeQueries({ queryKey: keys.timeline(kind, id) })
  queryClient.removeQueries({ queryKey: keys.deleteCheck(kind, id) })
  await refreshAfterWrite(queryClient, (key) => key[1] === kind && key[2] === id)
}

// ---------- Writes ----------

type Save<T> = { id?: number; input: T }

export function useSaveOrganization() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: Save<OrganizationInput>) =>
      id ? api.patch<Organization>(`/organizations/${id}`, input) : api.post<Organization>('/organizations', input),
    onSuccess: () => refreshAfterWrite(queryClient),
  })
}

export function useSaveContact() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: Save<ContactInput>) =>
      id ? api.patch<Contact>(`/contacts/${id}`, input) : api.post<Contact>('/contacts', input),
    onSuccess: () => refreshAfterWrite(queryClient),
  })
}

export function useSaveDeal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: Save<Partial<DealInput>>) =>
      id ? api.patch<DealSaved>(`/deals/${id}`, input) : api.post<DealSaved>('/deals', input),
    onSuccess: () => refreshAfterWrite(queryClient),
  })
}

export type DeletableKind = RecordKind | 'activities'

type DeleteVariables = {
  kind: DeletableKind
  id: number
  /**
   * Runs as soon as the delete succeeds, before the caches change. The component that
   * asked may unmount once the record leaves the cache, which would skip its callbacks.
   */
  onDeleted?: () => void
}

/** Deletes a record or an activity, then refreshes what it affects. */
export function useDeleteRecord() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ kind, id }: DeleteVariables) => api.delete(`/${kind}/${id}`),
    onSuccess: async (_data, { kind, id, onDeleted }) => {
      onDeleted?.()
      await (kind === 'activities' ? refreshAfterWrite(queryClient) : afterDelete(queryClient, kind, id))
    },
  })
}

export function useSaveActivity() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: Save<Partial<ActivityInput>>) =>
      id ? api.patch<Activity>(`/activities/${id}`, input) : api.post<Activity>('/activities', input),
    onSuccess: () => refreshAfterWrite(queryClient),
  })
}

type Move = { dealId: number; stage: StageKey; beforeDealId: number | null; today: string }
type MoveVariables = Move & { previous?: Pipeline }

/**
 * Moves a card on the pipeline. `move` changes the cached board straight away, in the
 * same event as the drop, so the column and board figures update before the backend
 * answers. If the backend refuses, the board is put back.
 */
export function useMoveDeal() {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({ dealId, stage, beforeDealId }: MoveVariables) =>
      api.post<DealSaved>(`/deals/${dealId}/move`, { stage, before_deal_id: beforeDealId }),
    onError: (_error, { previous }) => {
      if (previous) queryClient.setQueryData(keys.pipeline, previous)
    },
    onSettled: () => refreshAfterWrite(queryClient),
  })

  const move = (next: Move, callbacks?: Parameters<typeof mutation.mutate>[1]) => {
    void queryClient.cancelQueries({ queryKey: keys.pipeline })
    const previous = queryClient.getQueryData<Pipeline>(keys.pipeline)
    if (previous) {
      queryClient.setQueryData(
        keys.pipeline,
        moveCard(previous, next.dealId, next.stage, next.beforeDealId, next.today),
      )
    }
    mutation.mutate({ ...next, previous }, callbacks)
  }

  return { ...mutation, move }
}
