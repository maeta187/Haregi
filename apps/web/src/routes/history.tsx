import { createFileRoute } from '@tanstack/react-router'
import { requireSession } from '@/features/auth/hooks/require-session.ts'
import { useSession } from '@/features/auth/hooks/use-session.ts'
import { CoordinateHistory } from '@/features/coordinate/components/coordinate-history.tsx'
import { useCoordinateHistory } from '@/features/coordinate/hooks/use-coordinate-history.ts'

export const Route = createFileRoute('/history')({
  beforeLoad: async () => {
    await requireSession()
  },
  component: HistoryPage,
})

function HistoryPage() {
  const session = useSession()
  const history = useCoordinateHistory(session)

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <h1 className="font-heading mb-6 text-2xl font-semibold">コーデ履歴</h1>
      <CoordinateHistory {...history} />
    </main>
  )
}
