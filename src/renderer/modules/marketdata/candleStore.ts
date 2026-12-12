import type { Candle, Instrument, Timeframe } from '../../../shared/types'
import { aggregateCandles, mergeCandles } from './aggregate'
import { TF_SPECS } from './timeframes'

interface Entry { base: Candle[]; fromDate: string; exhausted: boolean; ver: number; agg: Map<string, { ver: number; data: Candle[] }> }
const cache = new Map<string, Entry>()
const inflight = new Map<string, Promise<unknown>>()

const key = (i: Instrument, base: number) => `${i.engine}/${i.market}/${i.board}/${i.secid}/${base}`
const mskToday = () => new Date(Date.now() + 3 * 3600_000)
const fmt = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (s: string, n: number) => fmt(new Date(Date.parse(s + 'T00:00:00Z') + n * 86400_000))

function dedupe<T>(k: string, f: () => Promise<T>): Promise<T> {
  const p = inflight.get(k) as Promise<T> | undefined
  if (p) return p
  const np = f().finally(() => inflight.delete(k))
  inflight.set(k, np)
  return np
}

const fetchRange = (i: Instrument, base: number, from: string, till: string) =>
  window.api.moex.candles({ engine: i.engine, market: i.market, board: i.board, secid: i.secid, interval: base as 1, from, till })

/** Первичная загрузка истории для таймфрейма (кэшируется по базовому интервалу MOEX). */
export function loadInitial(i: Instrument, tf: Timeframe): Promise<void> {
  const spec = TF_SPECS[tf], k = key(i, spec.base)
  if (cache.get(k)?.base.length) return Promise.resolve()
  return dedupe('init' + k, async () => {
    const till = fmt(mskToday())
    const from = addDays(till, -spec.lookbackDays)
    const base = await fetchRange(i, spec.base, from, till)
    cache.set(k, { base, fromDate: from, exhausted: base.length === 0, ver: 1, agg: new Map() })
  })
}

/** Подгрузка более ранней истории при прокрутке графика влево. Возвращает true, если что-то добавлено. */
export function loadOlder(i: Instrument, tf: Timeframe): Promise<boolean> {
  const spec = TF_SPECS[tf], k = key(i, spec.base)
  return dedupe('older' + k, async () => {
    const e = cache.get(k)
    if (!e || e.exhausted) return false
    for (let attempt = 0; attempt < 4; attempt++) { // пропускаем пустые окна (праздники)
      const till = addDays(e.fromDate, -1)
      const from = addDays(till, -spec.lookbackDays)
      e.fromDate = from
      const rows = await fetchRange(i, spec.base, from, till)
      if (rows.length) { e.base = mergeCandles(rows, e.base); e.ver++; return true }
      if (from < '1995-01-01') break
    }
    e.exhausted = true
    return false
  })
}

/** Обновление «хвоста» — подтягиваем свежие свечи без перезагрузки истории. */
export function refreshTail(i: Instrument, tf: Timeframe): Promise<boolean> {
  const spec = TF_SPECS[tf], k = key(i, spec.base)
  return dedupe('tail' + k, async () => {
    const e = cache.get(k)
    if (!e || !e.base.length) return false
    const last = e.base[e.base.length - 1]
    const from = addDays(fmt(new Date(last.time * 1000)), spec.intraday ? 0 : -7)
    const rows = await fetchRange(i, spec.base, from, fmt(mskToday()))
    if (!rows.length) return false
    const before = JSON.stringify(e.base[e.base.length - 1])
    e.base = mergeCandles(e.base, rows)
    const changed = e.base.length !== undefined && JSON.stringify(e.base[e.base.length - 1]) !== before || rows.length > 1
    if (changed) e.ver++
    return changed
  })
}

export function getCandles(i: Instrument, tf: Timeframe): { candles: Candle[]; ver: number } {
  const spec = TF_SPECS[tf], e = cache.get(key(i, spec.base))
  if (!e) return { candles: [], ver: 0 }
  const hit = e.agg.get(tf)
  if (hit && hit.ver === e.ver) return { candles: hit.data, ver: e.ver }
  const data = aggregateCandles(e.base, spec)
  e.agg.set(tf, { ver: e.ver, data })
  return { candles: data, ver: e.ver }
}
