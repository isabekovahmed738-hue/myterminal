import { create } from 'zustand'
import type { DataMode, Instrument, Quote } from '../../shared/types'
import { ikey, useWs } from './workspace'
import { useAlerts } from './alerts'

interface QuotesStore { quotes: Record<string, Quote>; mode: DataMode; error: string | null; fetchedAt: number }
export const useQuotes = create<QuotesStore>(() => ({ quotes: {}, mode: 'delayed', error: null, fetchedAt: 0 }))

/** Какие инструменты нужны прямо сейчас: открытые графики, активный watchlist, алерты. */
function wanted(): Instrument[] {
  const { ws } = useWs.getState()
  const m = new Map<string, Instrument>()
  ws.panes.slice(0, ws.layout).forEach((p) => m.set(ikey(p.instrument), p.instrument))
  ws.watchlists.find((l) => l.id === ws.activeWatchlistId)?.items.forEach((i) => m.set(ikey(i), i))
  useAlerts.getState().alerts.filter((a) => a.active).forEach((a) => m.set(ikey(a.instrument), a.instrument))
  return [...m.values()]
}

export async function pollQuotesOnce(): Promise<void> {
  const groups = new Map<string, Instrument[]>()
  for (const i of wanted()) {
    const g = `${i.engine}/${i.market}/${i.board}`
    groups.set(g, [...(groups.get(g) ?? []), i])
  }
  try {
    const next: Record<string, Quote> = {}
    let mode: DataMode = 'delayed'
    for (const [, items] of groups) {
      const f = items[0]
      const r = await window.api.moex.quotes({ engine: f.engine, market: f.market, board: f.board, secids: [...new Set(items.map((i) => i.secid))].slice(0, 200) })
      mode = r.mode
      for (const q of r.quotes) next[`${f.board}:${q.secid}`] = q
    }
    useQuotes.setState((s) => ({ quotes: { ...s.quotes, ...next }, mode, error: null, fetchedAt: Date.now() }))
  } catch (e) {
    useQuotes.setState({ error: e instanceof Error ? e.message : String(e) })
  }
}

let timer: ReturnType<typeof setInterval> | null = null
export function startQuotePolling(ms = 5000): () => void {
  void pollQuotesOnce()
  timer = setInterval(() => { if (!document.hidden) void pollQuotesOnce() }, ms)
  return () => { if (timer) clearInterval(timer) }
}

/** Статус актуальности данных: реальное время / задержка / исторические. */
export function dataStatus(q: Quote | undefined, mode: DataMode): { label: string; tone: 'ok' | 'warn' | 'off' } {
  if (!q?.updatedAt) return { label: 'нет данных', tone: 'off' }
  const t = Date.parse(q.updatedAt.replace(' ', 'T') + 'Z') / 1000
  const nowMsk = (Date.now() + 3 * 3600_000) / 1000
  if (nowMsk - t > 30 * 60) return { label: `на ${q.updatedAt.slice(0, 16)} (рынок закрыт или данные устарели)`, tone: 'warn' }
  return mode === 'realtime' ? { label: 'реальное время', tone: 'ok' } : { label: 'задержка ~15 мин', tone: 'warn' }
}
