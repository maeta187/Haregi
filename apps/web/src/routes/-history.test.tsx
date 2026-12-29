import { QueryClientProvider, focusManager } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'

import {
  CoordinateUnauthorizedError,
  fetchCoordinates,
  type Coordinate,
} from '@/features/coordinate/api/coordinate-api.ts'
import { authClient } from '@/lib/auth-client.ts'
import { createQueryClient } from '@/lib/query-client.ts'
import { routeTree } from '@/routeTree.gen'

vi.mock('@/lib/auth-client.ts', async () => {
  const { useSyncExternalStore } = await import('react')
  let state = { data: null as unknown, error: null, isPending: true }
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
  const store = {
    get: () => state,
    set: (next: typeof state) => {
      state = next
      listeners.forEach((listener) => listener())
    },
  }
  return {
    authClient: {
      getSession: vi.fn(),
      useSession: () => useSyncExternalStore(subscribe, store.get),
      $store: { atoms: { session: store } },
    },
  }
})

vi.mock(
  '@/features/coordinate/api/coordinate-api.ts',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@/features/coordinate/api/coordinate-api.ts')
    >()),
    fetchCoordinates: vi.fn(),
  }),
)

Object.assign(routeTree.options, { shellComponent: undefined })

async function renderHistory() {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/history'] }),
  })
  await router.load()
  const queryClient = createQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
  return { router, queryClient }
}

const sessionFor = (id: string) => ({
  session: { id: `session-${id}`, expiresAt: new Date(Date.now() + 60_000) },
  user: { id, name: id, email: `${id}@example.com`, areaCode: '130000' },
})

beforeEach(() => {
  vi.mocked(fetchCoordinates).mockReset().mockResolvedValue([])
  authClient.$store.atoms.session!.set({
    data: null,
    error: null,
    isPending: true,
  } as never)
  vi.mocked(authClient.getSession)
    .mockReset()
    .mockResolvedValue({ data: sessionFor('user-1'), error: null } as never)
})

it('記録が0件なら空状態を表示し、期間を指定せず履歴を取得する', async () => {
  await renderHistory()

  expect(await screen.findByText('まだコーデの記録がありません')).toBeVisible()
  expect(fetchCoordinates).toHaveBeenCalledExactlyOnceWith(
    undefined,
    expect.any(AbortSignal),
  )
})

const recorded: Coordinate = {
  id: 2,
  date: '2026-11-03',
  outerwear: 'コート',
  tops: 'シャツ',
  bottoms: 'デニム',
  maxTemperature: 18.5,
  minTemperature: 0,
  areaCode: '270000',
  tempStation: '62078',
  forecastIssuedAt: '2026-11-02T08:00:00.000Z',
  snapshotStatus: 'fresh',
  version: 1,
  createdAt: '2026-11-02T09:00:00.000Z',
  updatedAt: '2026-11-02T09:00:00.000Z',
}

it('日付降順の履歴に服装3項目、保存された最高・最低気温、記録時の地域名を表示する', async () => {
  vi.mocked(fetchCoordinates).mockResolvedValue([
    recorded,
    { ...recorded, id: 1, date: '2026-11-02', areaCode: '130000' },
  ])
  await renderHistory()

  const [latest, older] = await screen.findAllByRole('listitem')
  expect(latest).toHaveTextContent('2026年11月3日')
  expect(older).toHaveTextContent('2026年11月2日')
  for (const value of [
    'アウター',
    'コート',
    'トップス',
    'シャツ',
    'ボトムス',
    'デニム',
    '最高気温',
    '18.5℃',
    '最低気温',
    '0℃',
    '大阪府',
  ]) {
    expect(within(latest!).getByText(value)).toBeVisible()
  }
  expect(within(older!).getByText('東京都')).toBeVisible()
})

it('気温と地域のない記録も表示し、空の服装項目を示す', async () => {
  vi.mocked(fetchCoordinates).mockResolvedValue([
    {
      ...recorded,
      tops: '',
      bottoms: '',
      maxTemperature: null,
      minTemperature: null,
      areaCode: null,
      tempStation: null,
      forecastIssuedAt: null,
      snapshotStatus: 'unavailable',
    },
  ])
  await renderHistory()

  const item = within(await screen.findByRole('listitem'))
  expect(item.getByText('コート')).toBeVisible()
  expect(item.getByText('地域の記録なし')).toBeVisible()
  expect(item.getAllByText('—')).toHaveLength(2)
  expect(item.getAllByText('未入力')).toHaveLength(2)
})

it('未認証なら履歴を取得せず /login にリダイレクトする', async () => {
  vi.mocked(authClient.getSession).mockResolvedValue({
    data: null,
    error: null,
  } as never)
  const { router } = await renderHistory()

  expect(router.state.location.pathname).toBe('/login')
  expect(await screen.findByRole('heading', { name: 'ログイン' })).toBeVisible()
  expect(fetchCoordinates).not.toHaveBeenCalled()
})

it('フォーカス再取得中にアカウントが切り替わっても別ユーザーの応答を旧キャッシュに残さない', async () => {
  const first = { ...recorded, outerwear: 'Aのコート' }
  const second = { ...recorded, outerwear: 'Bのコート' }
  const inFlight = Promise.withResolvers<Coordinate[]>()
  vi.mocked(fetchCoordinates)
    .mockResolvedValueOnce([first])
    .mockReturnValueOnce(inFlight.promise)
    .mockResolvedValue([second])
  const { queryClient } = await renderHistory()
  expect(await screen.findByText('Aのコート')).toBeVisible()
  const firstKey = queryClient.getQueryCache().getAll()[0]!.queryKey

  try {
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await waitFor(() => expect(fetchCoordinates).toHaveBeenCalledTimes(2))
    vi.mocked(authClient.getSession).mockResolvedValue({
      data: sessionFor('user-2'),
      error: null,
    } as never)
    inFlight.resolve([second])

    expect(await screen.findByText('Bのコート')).toBeVisible()
    expect(screen.queryByText('Aのコート')).not.toBeInTheDocument()
    expect(fetchCoordinates).toHaveBeenCalledTimes(3)
    expect(queryClient.getQueryData(firstKey)).not.toEqual([second])
  } finally {
    focusManager.setFocused(undefined)
  }
})

it('履歴の取得が401なら再試行を表示せず /login に誘導する', async () => {
  vi.mocked(fetchCoordinates).mockRejectedValue(
    new CoordinateUnauthorizedError(),
  )
  const { router } = await renderHistory()

  expect(await screen.findByRole('heading', { name: 'ログイン' })).toBeVisible()
  expect(router.state.location.pathname).toBe('/login')
  expect(
    screen.queryByRole('button', { name: '再試行' }),
  ).not.toBeInTheDocument()
  expect(fetchCoordinates).toHaveBeenCalledTimes(1)
})

it('取得失敗時にエラーを表示し、再試行で履歴を読み込める', async () => {
  vi.mocked(fetchCoordinates)
    .mockRejectedValueOnce(new Error('通信エラー'))
    .mockResolvedValue([recorded])
  await renderHistory()

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'コーデ履歴を読み込めませんでした',
  )
  await userEvent.click(screen.getByRole('button', { name: '再試行' }))
  expect(await screen.findByText('コート')).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(fetchCoordinates).toHaveBeenCalledTimes(2)
})

it('再取得に失敗しても表示中の履歴を残し、エラーと再試行を併記する', async () => {
  vi.mocked(fetchCoordinates)
    .mockResolvedValueOnce([recorded])
    .mockRejectedValueOnce(new Error('通信エラー'))
    .mockResolvedValue([{ ...recorded, outerwear: '更新後のコート' }])
  await renderHistory()
  expect(await screen.findByText('コート')).toBeVisible()

  try {
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '最新のコーデ履歴を読み込めませんでした',
    )
    expect(screen.getByText('コート')).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: '再試行' }))
    expect(await screen.findByText('更新後のコート')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  } finally {
    focusManager.setFocused(undefined)
  }
})

it.each([
  ['サーバーエラー', { status: 500 }],
  ['通信エラー', new TypeError('Failed to fetch')],
])(
  'セッションを確認できない場合(%s)は /login に送らず、再試行で履歴を表示する',
  async (_label, error) => {
    vi.mocked(fetchCoordinates).mockResolvedValue([recorded])
    const { router } = await renderHistory()
    expect(await screen.findByText('コート')).toBeVisible()
    const refetch = vi.fn(async () => {
      authClient.$store.atoms.session!.set({
        data: sessionFor('user-1'),
        error: null,
        isPending: false,
        refetch,
      } as never)
    })

    act(() => {
      authClient.$store.atoms.session!.set({
        data: null,
        error,
        isPending: false,
        refetch,
      } as never)
    })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'コーデ履歴を読み込めませんでした',
    )
    expect(router.state.location.pathname).toBe('/history')
    expect(screen.queryByText('コート')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '再試行' }))
    expect(await screen.findByText('コート')).toBeVisible()
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  },
)

it('表示中にセッションが401になったら /login に誘導する', async () => {
  vi.mocked(fetchCoordinates).mockResolvedValue([recorded])
  const { router } = await renderHistory()
  expect(await screen.findByText('コート')).toBeVisible()

  act(() => {
    authClient.$store.atoms.session!.set({
      data: null,
      error: { status: 401 },
      isPending: false,
    } as never)
  })

  expect(await screen.findByRole('heading', { name: 'ログイン' })).toBeVisible()
  expect(router.state.location.pathname).toBe('/login')
})

it('履歴はリストとして公開し、カードの外に行頭記号と字下げを出さない', async () => {
  vi.mocked(fetchCoordinates).mockResolvedValue([recorded])
  await renderHistory()

  const list = await screen.findByRole('list', { name: '保存したコーデ' })
  expect(list).not.toHaveClass('list-disc')
  expect(list).not.toHaveClass('pl-5')
})
