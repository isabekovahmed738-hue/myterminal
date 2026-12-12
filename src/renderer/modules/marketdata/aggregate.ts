import type { Candle } from '../../../shared/types.ts'
import type { TfSpec } from './timeframes.ts'

const SESSION_START_SEC = 10 * 3600 // основная сессия MOEX начинается в 10:00 МСК

/** Ключ (время открытия) итоговой свечи для базовой свечи с временем t. */
export function bucketKey(t: number, bucketSec: number, sessionAnchor: boolean): number {
  if (!sessionAnchor) return Math.floor(t / bucketSec) * bucketSec
  const dayStart = Math.floor(t / 86400) * 86400
  const b = Math.max(0, Math.floor((t - dayStart - SESSION_START_SEC) / bucketSec))
  return dayStart + SESSION_START_SEC + b * bucketSec
}

/** Агрегирует отсортированные по времени свечи в более крупные. */
export function aggregateCandles(src: Candle[], spec: Pick<TfSpec, 'bucketSec' | 'sessionAnchor' | 'aggregate'>): Candle[] {
  if (!spec.aggregate) return src
  const out: Candle[] = []
  let cur: Candle | null = null
  for (const c of src) {
    const key = bucketKey(c.time, spec.bucketSec, spec.sessionAnchor)
    if (cur && cur.time === key) {
      if (c.high > cur.high) cur.high = c.high
      if (c.low < cur.low) cur.low = c.low
      cur.close = c.close
      cur.volume += c.volume
    } else {
      cur = { time: key, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume }
      out.push(cur)
    }
  }
  return out
}

/** Слияние двух наборов свечей; при совпадении времени побеждает `b`. */
export function mergeCandles(a: Candle[], b: Candle[]): Candle[] {
  const map = new Map<number, Candle>()
  for (const c of a) map.set(c.time, c)
  for (const c of b) map.set(c.time, c)
  return [...map.values()].sort((x, y) => x.time - y.time)
}
