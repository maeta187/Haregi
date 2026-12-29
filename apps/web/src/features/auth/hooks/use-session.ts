import { useSessionStore, verifyBrowserSession } from '../api/auth-api.ts'

/** ログイン状態の出し分けに使うセッション。 */
export function useSession() {
  const { data, error, isPending, refetch } = useSessionStore()

  return {
    user: data?.user ?? null,
    sessionId: data?.session.id,
    isPending,
    // 401 は未認証。それ以外は確認できなかっただけなので、ログアウト扱いにしない。
    isUnavailable: !data && Boolean(error) && error?.status !== 401,
    refetchSession: refetch,
    verifySession: verifyBrowserSession,
  }
}
