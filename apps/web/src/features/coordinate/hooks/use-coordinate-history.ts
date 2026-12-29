import { useQuery } from '@tanstack/react-query'
import { useHydrated, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import {
  CoordinateUnauthorizedError,
  fetchCoordinates,
} from '../api/coordinate-api.ts'

type HistorySession = {
  user: { id: string } | null
  sessionId: string | undefined
  isPending: boolean
  isUnavailable: boolean
  refetchSession: () => Promise<unknown>
  verifySession: (signal: AbortSignal) => Promise<{
    user: { id: string }
    session: { id: string }
  } | null>
}

export function useCoordinateHistory({
  user,
  sessionId,
  isPending,
  isUnavailable,
  refetchSession,
  verifySession,
}: HistorySession) {
  const userId = user?.id
  const navigate = useNavigate()
  const hydrated = useHydrated()
  const query = useQuery({
    queryKey: ['coordinates', userId, 'history', sessionId],
    enabled: !isPending && Boolean(userId && sessionId),
    queryFn: async ({ signal }) => {
      const verify = async () => {
        signal.throwIfAborted()
        const current = await verifySession(signal)
        if (!current) throw new CoordinateUnauthorizedError()
        if (current.user.id !== userId || current.session.id !== sessionId) {
          throw new Error('履歴の取得中にログイン状態が変わりました')
        }
      }

      // Cookie はタブ間で共有されるため、応答をキャッシュする前にも照合する。
      await verify()
      const rows = await fetchCoordinates(undefined, signal)
      await verify()
      return rows
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })

  const needsLogin =
    (!isPending && !isUnavailable && !sessionId) ||
    query.error instanceof CoordinateUnauthorizedError
  useEffect(() => {
    if (needsLogin) void navigate({ to: '/login', replace: true })
  }, [navigate, needsLogin])

  return {
    items: needsLogin ? undefined : query.data,
    // hydration 中は SSR と同じ読み込み表示を保つ。
    isError: !needsLogin && ((hydrated && isUnavailable) || query.isError),
    isFetching: query.isFetching,
    onRetry: () => void (isUnavailable ? refetchSession() : query.refetch()),
  }
}
