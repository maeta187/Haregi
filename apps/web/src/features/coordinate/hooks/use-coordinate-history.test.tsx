import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider,
} from '@tanstack/react-router'
import { act, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { CoordinateHistory } from '../components/coordinate-history.tsx'
import { useCoordinateHistory } from './use-coordinate-history.ts'

function History({ isUnavailable }: { isUnavailable: boolean }) {
  const history = useCoordinateHistory({
    user: null,
    sessionId: undefined,
    isPending: !isUnavailable,
    isUnavailable,
    refetchSession: vi.fn(),
    verifySession: vi.fn(),
  })
  return <CoordinateHistory {...history} />
}

it('hydration 前にセッション確認が失敗しても、SSR の表示と食い違わずエラーを表示する', async () => {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory(),
  })
  const page = (isUnavailable: boolean) => (
    <RouterContextProvider router={router as never}>
      <QueryClientProvider client={new QueryClient()}>
        <History isUnavailable={isUnavailable} />
      </QueryClientProvider>
    </RouterContextProvider>
  )
  const container = document.createElement('div')
  document.body.append(container)
  container.innerHTML = renderToString(page(false))
  expect(container).toHaveTextContent('コーデ履歴を読み込んでいます')

  const onRecoverableError = vi.fn()
  const root = await act(async () =>
    hydrateRoot(container, page(true), { onRecoverableError }),
  )
  try {
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(onRecoverableError).not.toHaveBeenCalled()
  } finally {
    act(() => root.unmount())
    container.remove()
  }
})
