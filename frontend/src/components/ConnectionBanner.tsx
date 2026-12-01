import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleAlert } from 'lucide-react'
import { useEffect, useSyncExternalStore } from 'react'
import { api, isUnreachable, unreachableMessage } from '../api/client'

/** True while any query on screen last failed because the server couldn't be reached. */
function useServerUnreachable(): boolean {
  const cache = useQueryClient().getQueryCache()
  return useSyncExternalStore(
    (onChange) => cache.subscribe(onChange),
    () => cache.getAll().some((query) => query.state.status === 'error' && isUnreachable(query.state.error)),
  )
}

/**
 * "Accountable can't reach its server..." (spec 3.12), worded for the web or for `npm run dev`.
 * While it shows, it checks the server every few seconds, and fetches everything again once it answers.
 */
export function ConnectionBanner() {
  const unreachable = useServerUnreachable()
  const queryClient = useQueryClient()
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => api.get<{ status: string }>('/health'),
    enabled: unreachable,
    refetchInterval: 3000,
    retry: false,
  })

  useEffect(() => {
    if (unreachable && health.isSuccess && health.fetchStatus === 'idle') {
      void queryClient.refetchQueries({ predicate: (query) => query.state.status === 'error' })
    }
  }, [unreachable, health.isSuccess, health.fetchStatus, health.dataUpdatedAt, queryClient])

  if (!unreachable) return null
  return (
    <div
      role="alert"
      className="flex items-center gap-2 bg-alert-strong px-6 py-2.5 text-[14px] font-medium text-white"
    >
      <CircleAlert size={16} aria-hidden="true" />
      {unreachableMessage()}
    </div>
  )
}
