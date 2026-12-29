import { findArea, formatJstDate, formatTemperature } from '@haregi/schema'
import { Alert, AlertTitle } from '@/components/ui/alert.tsx'
import { Button } from '@/components/ui/button.tsx'
import type { Coordinate } from '../api/coordinate-api.ts'

type Props = {
  items: Coordinate[] | undefined
  isError: boolean
  isFetching: boolean
  onRetry: () => void
}

export function CoordinateHistory({
  items,
  isError,
  isFetching,
  onRetry,
}: Props) {
  return (
    <div className="grid gap-4">
      {isError && (
        <div className="flex flex-col items-start gap-3">
          <Alert variant="destructive">
            <AlertTitle>
              {items
                ? '最新のコーデ履歴を読み込めませんでした'
                : 'コーデ履歴を読み込めませんでした'}
            </AlertTitle>
          </Alert>
          <Button
            type="button"
            variant="outline"
            disabled={isFetching}
            onClick={onRetry}
          >
            再試行
          </Button>
        </div>
      )}
      {items ? (
        <HistoryList items={items} />
      ) : (
        !isError && <output>コーデ履歴を読み込んでいます</output>
      )}
    </div>
  )
}

function HistoryList({ items }: { items: Coordinate[] }) {
  if (items.length === 0) return <p>まだコーデの記録がありません</p>

  // list-style: none は Safari でリストの読み上げを失うため、空文字の行頭記号を使う。
  return (
    <ol aria-label="保存したコーデ" className="grid list-[''] gap-4">
      {items.map((item) => (
        <li key={item.id} className="min-w-0 rounded-lg border p-4">
          <h2 className="font-semibold">
            <time dateTime={item.date}>{formatJstDate(item.date)}</time>
          </h2>
          <dl className="text-muted-foreground mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <div className="flex gap-1">
              <dt>最高気温</dt>
              <dd>
                {item.maxTemperature === null
                  ? '—'
                  : formatTemperature(item.maxTemperature)}
              </dd>
            </div>
            <div className="flex gap-1">
              <dt>最低気温</dt>
              <dd>
                {item.minTemperature === null
                  ? '—'
                  : formatTemperature(item.minTemperature)}
              </dd>
            </div>
            <div className="flex gap-1">
              <dt>記録時の地域</dt>
              <dd>
                {item.areaCode === null
                  ? '地域の記録なし'
                  : (findArea(item.areaCode)?.name ?? '地域不明')}
              </dd>
            </div>
          </dl>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <div className="min-w-0">
              <dt className="text-muted-foreground">アウター</dt>
              <dd className="wrap-anywhere">{item.outerwear || '未入力'}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">トップス</dt>
              <dd className="wrap-anywhere">{item.tops || '未入力'}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-muted-foreground">ボトムス</dt>
              <dd className="wrap-anywhere">{item.bottoms || '未入力'}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ol>
  )
}
